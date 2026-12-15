import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Literal, Optional, Union, Callable, Self

from dataclasses_json import DataClassJsonMixin, config
from pydantic import BaseModel, Field, model_validator

from backend.utils.asset_url import to_asset_url
from backend.utils.constants import ONE_DAY_IN_SECONDS

VIDEO_URL_FIELDS: list[str] = ["input_file", "output_file", "thumbnail"]
DOWNLOAD_URL_FIELDS: list[str] = ["link"]


@dataclass
class ProgressMessage(DataClassJsonMixin):
    id: str | float | int
    value: float
    description: str | None = None
    type: str = "Progress"


@dataclass
class DownloadMessage(DataClassJsonMixin):
    link: str = field(metadata=config(encoder=lambda x: to_asset_url(x)))
    type: str = "Download"


@dataclass
class BasicMessage(DataClassJsonMixin):
    text: str
    type: str = "Basic"


@dataclass
class ErrorMessage(DataClassJsonMixin):
    message: str
    type: str = "Error"


CallbackMessage = Union[BasicMessage, ProgressMessage, DownloadMessage, ErrorMessage]
CustomCallback = Optional[Callable[[CallbackMessage], None]]


class ProcessingStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    CANCELLING = "cancelling"
    CANCELLED = "cancelled"
    COMPLETED = "completed"
    FAILED = "failed"


class JobStatus(str, Enum):
    CREATED = "created"
    EDITED = "edited"
    CANCELLED = "cancelled"
    DELETED = "deleted"


type Status = Union[ProcessingStatus, JobStatus]


@dataclass
class VideoProcessingData(DataClassJsonMixin):
    input_file: str = field(metadata=config(encoder=lambda x: to_asset_url(x)))
    output_file: str = field(metadata=config(encoder=lambda x: to_asset_url(x)))
    only_plot: bool
    custom_scene: Optional[tuple[int, int, float | None]]
    thumbnail: str = field(metadata=config(encoder=lambda x: to_asset_url(x)))


@dataclass
class AnimeEvent(DataClassJsonMixin):
    status: ProcessingStatus
    data: Optional[CallbackMessage] = None


@dataclass
class Job[TData, TEvent](DataClassJsonMixin):
    id: str
    data: TData
    events: list[TEvent] = field(default_factory=list)
    status: ProcessingStatus = ProcessingStatus.QUEUED
    created_at: float = field(default_factory=time.time)
    started_at: Optional[float] = None
    finished_at: Optional[float] = None


@dataclass
class VideoJob(Job[VideoProcessingData, CallbackMessage]):
    pass


@dataclass
class JobUpdate[TEvent](DataClassJsonMixin):
    event: Optional[TEvent] = None
    status: Optional[ProcessingStatus] = None
    started_at: Optional[float] = None
    finished_at: Optional[float] = None


@dataclass
class WebsocketSnapshotMessage[TData](DataClassJsonMixin):
    id: str
    job: TData
    type: Literal["snapshot"] = "snapshot"


@dataclass
class WebsocketSnapshotListMessage[TData](DataClassJsonMixin):
    jobs: list[TData]
    type: Literal["snapshots"] = "snapshots"


@dataclass
class WebsocketEventsMessage[TData](DataClassJsonMixin):
    events: list[TData]
    type: Literal["events"] = "events"


type WebsocketMessage[TData] = (
    WebsocketSnapshotMessage[TData]
    | WebsocketSnapshotListMessage[TData]
    | WebsocketEventsMessage[TData]
)


class JobUpsertRequest(BaseModel):
    output_filename: str = Field(..., min_length=3, max_length=255)
    only_plot: bool
    custom_scene_start_sec: Optional[int] = Field(
        default=None, ge=0, le=ONE_DAY_IN_SECONDS
    )
    custom_scene_end_sec: Optional[int] = Field(
        default=None, ge=0, le=ONE_DAY_IN_SECONDS
    )
    custom_scene_factor: Optional[float] = Field(default=None, gt=0)

    @model_validator(mode="after")
    def validate_scene_range(self) -> Self:
        if self.custom_scene_end_sec is None:
            return self

        self.custom_scene_start_sec: int = self.custom_scene_start_sec or 0
        if self.custom_scene_end_sec <= self.custom_scene_start_sec:
            raise ValueError(
                "Custom Scene End Scene must be greater than Custom Scene Start Scene (default 0)"
            )

        return self
