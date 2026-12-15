import os
import shutil
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated

from dataclasses_json import DataClassJsonMixin
from fastapi import UploadFile, Form, HTTPException, status
from pydantic import ValidationError

from backend.models import CallbackMessage, VideoProcessingData, JobUpsertRequest
from backend.processing.ffmpeg_helper import FfmpegHelper
from backend.processing.notifier import Notifier
from backend.utils.constants import UPLOAD_DIR, OUTPUT_DIR


@dataclass
class SaveUploadFileResult(DataClassJsonMixin):
    dest_path: str
    thumbnail: str
    messages: list[CallbackMessage]


def save_upload_file(input_file: UploadFile):
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    messages = []

    def callback(message: CallbackMessage) -> None:
        messages.append(message)

    notifier = Notifier(callback)
    dest_path = Path(os.path.join(UPLOAD_DIR, f"{uuid.uuid4()}.mkv"))

    input_file.file.seek(0)
    with dest_path.open("wb") as out_file:
        shutil.copyfileobj(input_file.file, out_file)

    ffmpeg_helper = FfmpegHelper(str(dest_path), notifier)
    thumbnail = ffmpeg_helper.generate_thumbnail(str(OUTPUT_DIR))

    return SaveUploadFileResult(str(dest_path), thumbnail, messages)


def build_processing_data(
    input_file: str, thumbnail: str, body: Annotated[str, Form(...)]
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
    output_file = os.path.join(
        OUTPUT_DIR, f"{parsed_body.output_filename}_{uuid.uuid4()}.mkv"
    )

    return VideoProcessingData(
        input_file=input_file,
        thumbnail=thumbnail,
        output_file=output_file,
        only_plot=parsed_body.only_plot,
        custom_scene=custom_scene,
    )
