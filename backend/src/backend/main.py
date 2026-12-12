import asyncio
import os
from pathlib import Path
import uuid
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import (
    FastAPI,
    File,
    Form,
    HTTPException,
    Response,
    UploadFile,
    WebSocket,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from broadcaster import Broadcaster
from connection_manager import ConnectionManager
from models import (
    CallbackMessage,
    JobUpdate,
    VideoProcessingData,
    WebsocketSnapshotListMessage,
    WebsocketSnapshotMessage,
)
from src.ffmpeg_helper import FfmpegHelper
from src.notifier import Notifier
from store import Store
from utils import (
    OUTPUT_DIR,
    UPLOAD_DIR,
    SaveUploadFileResult,
    build_processing_data,
    save_upload_file,
)
from video_processor import video_processor
from worker import Worker

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
manager = ConnectionManager()
broadcaster = Broadcaster[CallbackMessage](
    manager, interval=0.5
)  # <=10 ws msgs/sec per job
store = Store[VideoProcessingData, CallbackMessage](broadcaster)
worker = Worker[VideoProcessingData, CallbackMessage](
    store, video_processor, broadcaster
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    manager.bind_loop(asyncio.get_running_loop())
    flush_task = asyncio.create_task(broadcaster.run())
    try:
        yield
    finally:
        flush_task.cancel()
        try:
            await flush_task
        except asyncio.CancelledError:
            pass
        worker.shutdown()


app = FastAPI(title="Anime Undimmer API", lifespan=lifespan)
origins = [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# app.frontend("/", directory=os.path.join(PROJECT_ROOT, "..", "frontend", 'dist', "client"))
app.mount("/output", StaticFiles(directory=str(OUTPUT_DIR)), name="output")
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")


@app.get("/hello")
def index():
    return {"message": "Hello World"}


@app.get("/api/ping")
async def ping():
    """Proves the API stays responsive while a blocking job is running."""
    return {"pong": True}


@app.get("/api/jobs")
async def list_jobs():
    return store.get_all()


@app.get("/api/stats")
async def stats():
    jobs = store.get_all()
    return {
        "broadcaster": broadcaster.stats,
        "jobs_total": len(jobs),
        "jobs_running": sum(1 for j in jobs if j.status == "running"),
    }


@app.get("/api/jobs/{job_id}")
async def get_job(job_id: str):
    job = store.get_job(job_id)
    if job is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "job not found")
    return job


@app.post("/api/jobs", status_code=status.HTTP_201_CREATED)
async def create_job(
    input_file: Annotated[UploadFile, File(...)],
    body: Annotated[str, Form(...)],
) -> str:
    result = save_upload_file(input_file)
    job_id = store.create(
        build_processing_data(result.dest_path, result.thumbnail, body)
    )

    [store.update(job_id, JobUpdate(message)) for message in result.messages]
    worker.submit(job_id)
    return job_id


@app.post("/api/jobs/easy")
async def create_job_easy() -> str:
    dest_path = Path(UPLOAD_DIR, "happy_path.mkv")
    messages = []

    def callback(message: CallbackMessage) -> None:
        print(message)
        messages.append(message)

    notifier = Notifier(callback)
    ffmpeg_helper = FfmpegHelper(str(dest_path), notifier)
    thumbnail = ffmpeg_helper.generate_thumbnail(str(OUTPUT_DIR))
    data = VideoProcessingData(
        input_file=str(dest_path),
        output_file=f"Hello World {uuid.uuid4()}",
        only_plot=False,
        custom_scene=None,
        thumbnail=thumbnail,
        output_dir=str(OUTPUT_DIR),
    )

    job_id = store.create(data)

    [store.update(job_id, JobUpdate(message)) for message in messages]
    worker.submit(job_id)
    return job_id


@app.patch("/api/jobs/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
async def edit_job(
    job_id: str,
    body: Annotated[str, Form(...)],
    input_file: Annotated[UploadFile | None, File(...)] = None,
) -> Response:
    record = store.get_record(job_id)
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Job not found"
        )

    result: SaveUploadFileResult = (
        SaveUploadFileResult(record.job.data.input_file, record.job.data.thumbnail, [])
        if input_file is None
        else save_upload_file(input_file)
    )

    if (
        store.update_payload(
            job_id, build_processing_data(result.dest_path, result.thumbnail, body)
        )
        is None
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Job not found"
        )
    [store.update(job_id, JobUpdate(message)) for message in result.messages]
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# TODO: Test Cancellation
@app.post("/api/jobs/{job_id}/cancel")
async def cancel_job(job_id: str):
    is_cancelled = store.cancel(job_id)
    if not is_cancelled:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Job not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.delete("/api/jobs/{job_id}")
async def delete_job(job_id: str):
    is_deleted = store.delete(job_id)
    if not is_deleted:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Job not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --------------------------------------------------------------------------
# WebSockets
# --------------------------------------------------------------------------
@app.websocket("/ws/jobs")
async def ws_all_jobs(ws: WebSocket):
    """Full snapshot on connect, then every event for every job."""
    await manager.connect_global(ws)
    try:
        await ConnectionManager.send_json(
            ws, WebsocketSnapshotListMessage(store.get_all())
        )
        while True:
            await ws.receive_text()  # client pings, we don't care
    finally:
        manager.disconnect(ws)


@app.websocket("/ws/jobs/{job_id}")
async def ws_one_job(ws: WebSocket, job_id: str):
    """Only events for this job id."""
    await manager.connect_job(ws, job_id)
    try:
        await ConnectionManager.send_json(
            ws, WebsocketSnapshotMessage(id=job_id, job=store.get_job(job_id))
        )
        while True:
            await ws.receive_text()
    finally:
        manager.disconnect(ws, job_id)
