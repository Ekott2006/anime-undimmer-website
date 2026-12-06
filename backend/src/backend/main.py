from __future__ import annotations

import asyncio
import os
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from store import EventSignal, GenericJobStore, Job
from video_processor import video_processor
from worker import GenericRunner
from models import (
    AnimeEvent,
    CallbackMessage,
    ProcessingStatus,
    TERMINAL,
    VideoProcessingData,
)

# FIXME: Make it cleaner
BASE_DIR = Path(__file__).resolve().parent


# ---------------------------------------------------------------------------
# Specific glue: this is the ONLY place that knows about VideoProcessingArgs
# and AnimeEvent.  Every generic piece above is parameterised.
# ---------------------------------------------------------------------------
def make_event(status: ProcessingStatus, data: Optional[CallbackMessage]) -> AnimeEvent:
    return AnimeEvent(status=status, data=data)


def progress_of(event: AnimeEvent) -> Optional[float]:
    return event.data.progress if event.data else None


def job_to_dict(job: Job) -> dict:
    return {
        "id": job.id,
        "args": job.args,
        "status": job.status.value,
        "progress": job.progress,
        "message": job.message,
        "result": job.result,
        "error": job.error,
        "created_at": job.created_at,
        "started_at": job.started_at,
        "finished_at": job.finished_at,
        "event_count": job.event_count,
    }


# ---------------------------------------------------------------------------
# Wire generic infrastructure with the specific glue
# ---------------------------------------------------------------------------
job_signal = EventSignal()          # per-job subscribers
global_signal = EventSignal()       # global subscribers (job list changes)


def on_change(job_id: str) -> None:
    job_signal.notify(job_id)
    global_signal.notify("__global__")


store = GenericJobStore[VideoProcessingData, AnimeEvent](
    job_to_dict_fn=job_to_dict,
    max_events_per_job=None,        # unbounded -> keep every event
)
runner = GenericRunner[VideoProcessingData, AnimeEvent](
    store=store,
    process_fn=video_processor,
    make_event=make_event,
    progress_of=progress_of,
    on_event=on_change,
    on_job_change=on_change,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    loop = asyncio.get_running_loop()
    job_signal.bind_loop(loop)
    global_signal.bind_loop(loop)
    try:
        yield
    finally:
        runner.shutdown()


app = FastAPI(title="Generic Job Runner", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=os.path.join(BASE_DIR, "..", "..", "static")), name="static")


# ---------------------------------------------------------------------------
# REST
# ---------------------------------------------------------------------------
@app.get("/")
async def index():
    return FileResponse(os.path.join(BASE_DIR, "..", "..", "static", "index.html"))


@app.get("/api/ping")
async def ping():
    return {"pong": True}


@app.get("/api/jobs")
async def list_jobs():
    return [store.to_dict(j) for j in store.all()]


@app.get("/api/jobs/{job_id}")
async def get_job(job_id: str):
    job = store.get(job_id)
    if job is None:
        raise HTTPException(404, "job not found")
    return store.to_dict(job)


@app.post("/api/jobs", status_code=201)
async def create_job(body: VideoProcessingData):
    job = store.create(body)
    runner.submit(job.id)
    return store.to_dict(job)


@app.post("/api/jobs/{job_id}/cancel")
async def cancel_job(job_id: str):
    job = store.get(job_id)
    if job is None:
        raise HTTPException(404, "job not found")
    if job.status in TERMINAL:
        return store.to_dict(job)
    store.request_cancel(job_id)
    if job.status == ProcessingStatus.QUEUED:
        store.update(job_id, status=ProcessingStatus.CANCELLED,
                     finished_at=time.time(), message="cancelled before start")
    else:
        store.update(job_id, status=ProcessingStatus.CANCELLING,
                     message="cancelling")
    return store.to_dict(job)


@app.delete("/api/jobs/{job_id}")
async def delete_job(job_id: str):
    if not store.delete(job_id):
        raise HTTPException(404, "job not found")
    return {"deleted": job_id}


@app.get("/api/jobs/{job_id}/events")
async def get_events(job_id: str, since: int = 0, limit: int = 1000):
    if store.get(job_id) is None:
        raise HTTPException(404, "job not found")
    events = store.events_since(job_id, since, limit=limit)
    return {
        "events": [{"seq": s, "event": e} for s, e in events],
        "next_since": events[-1][0] + 1 if events else since,
    }


# ---------------------------------------------------------------------------
# WebSocket: per-job event stream.  Each frame is a raw AnimeEvent (the exact
# shape from models.py).  Clients resume with ?since=N; reconnect is lossless
# because the client tracks (since_param + events_received_this_session).
# ---------------------------------------------------------------------------
@app.websocket("/ws/jobs/{job_id}")
async def ws_job(ws: WebSocket, job_id: str, since: int = 0):
    await ws.accept()
    sub = job_signal.subscribe(job_id)
    last_seq = since - 1
    try:
        while True:
            # Drain all events newer than last_seq
            events = store.events_since(job_id, last_seq + 1)
            for seq, event in events:
                await ws.send_json(event)       # <- AnimeEvent
                last_seq = seq

            job = store.get(job_id)
            if job is None:
                break                                        # deleted
            if job.status in TERMINAL and last_seq + 1 >= job.event_count:
                break                                        # fully streamed

            if not events:
                try:
                    await asyncio.wait_for(sub.wait(), timeout=5.0)
                except asyncio.TimeoutError:
                    pass
                sub.clear()
    except WebSocketDisconnect:
        pass
    finally:
        job_signal.unsubscribe(job_id, sub)


# ---------------------------------------------------------------------------
# WebSocket: global job list.  Snapshot on connect, then a new snapshot each
# time any job changes.  No per-tick events here (those are per-job only).
# ---------------------------------------------------------------------------
@app.websocket("/ws/jobs")
async def ws_global(ws: WebSocket):
    await ws.accept()
    sub = global_signal.subscribe("__global__")
    try:
        await ws.send_json({
            "type": "snapshot",
            "jobs": [store.to_dict(j) for j in store.all()],
        })
        while True:
            try:
                await asyncio.wait_for(sub.wait(), timeout=10.0)
            except asyncio.TimeoutError:
                pass
            sub.clear()
            await ws.send_json({
                "type": "snapshot",
                "jobs": [store.to_dict(j) for j in store.all()],
            })
    except WebSocketDisconnect:
        pass
    finally:
        global_signal.unsubscribe("__global__", sub)