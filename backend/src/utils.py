import os
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated

from dataclasses_json import DataClassJsonMixin
from fastapi import Form, HTTPException, UploadFile, status
from joblib.disk import shutil
from pydantic import ValidationError

from ffmpeg_helper import FfmpegHelper
from models import JobUpsertRequest, VideoProcessingData, CallbackMessage
from notifier import Notifier

PROJECT_ROOT = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..")
)
UPLOAD_DIR = Path(PROJECT_ROOT, "uploads")
OUTPUT_DIR = Path(PROJECT_ROOT, "output")


@dataclass
class SaveUploadFileResult(DataClassJsonMixin):
    dest_path: str
    thumbnail: str
    messages: list[CallbackMessage]


def save_upload_file(input_file: UploadFile):
    print("FILENAME: ", input_file.filename)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    messages = []
    def callback(message: CallbackMessage) -> None:
        print(message)
        messages.append(message)

    notifier = Notifier(callback)
    dest_path = Path(os.path.join(UPLOAD_DIR, f"{uuid.uuid4()}.mkv"))

    print("DESTINATION PATH: ", str(dest_path))

    input_file.file.seek(0)
    with dest_path.open("wb") as out_file:
        shutil.copyfileobj(input_file.file, out_file)

    ffmpeg_helper = FfmpegHelper(str(dest_path), notifier)
    thumbnail = ffmpeg_helper.generate_thumbnail(str(OUTPUT_DIR))

    return SaveUploadFileResult(str(dest_path), thumbnail, messages)


def build_processing_data(
        input_file: str,
        thumbnail: str,
        body: Annotated[str, Form(...)]
) -> VideoProcessingData:
    try:
        parsed_body = JobUpsertRequest.model_validate_json(body)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=exc.errors(),
        ) from exc

    custom_scene = (
        (
            parsed_body.custom_scene_start_sec,
            parsed_body.custom_scene_end_sec,
            parsed_body.custom_scene_factor,
        )
        if parsed_body.custom_scene_end_sec is not None
        else None
    )

    return VideoProcessingData(
        input_file=input_file,
        thumbnail=thumbnail,
        output_file=f"{parsed_body.output_filename}_{uuid.uuid4()}.mkv",
        only_plot=parsed_body.only_plot,
        custom_scene=custom_scene,
        output_dir=str(OUTPUT_DIR),
    )
