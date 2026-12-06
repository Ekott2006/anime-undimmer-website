from dataclasses import dataclass
from enum import Enum
from typing import Literal, Optional, Union, Callable, Awaitable

from dataclasses_json import DataClassJsonMixin

@dataclass
class ProgressMessage(DataClassJsonMixin):
    id: str | float | int
    value: float
    description: str | None = None
    type: str = "Progress"


@dataclass
class DownloadMessage(DataClassJsonMixin):
    link: str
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
Callback = Optional[Callable[[CallbackMessage], None]]


class ProcessingStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    CANCELLING = "cancelling"
    CANCELLED = "cancelled"
    COMPLETED = "completed"
    FAILED = "failed"


TERMINAL = frozenset(
    {ProcessingStatus.COMPLETED, ProcessingStatus.FAILED, ProcessingStatus.CANCELLED}
)


# FIXME: Rename this class
@dataclass
class VideoProcessingData(DataClassJsonMixin):
    input_file: str
    thumbnail: Optional[str] = None
    output_file: Optional[str] = None
    only_plot: bool = False
    custom_scene: Optional[list[str]] = None

@dataclass
class VideoProcessingArgs(DataClassJsonMixin):
    input_file: str
    output_file: str
    output_dir: str
    only_plot: bool
    custom_scene: Optional[list[str]] = None


@dataclass
class AnimeEvent(DataClassJsonMixin):
    status: ProcessingStatus
    data: Optional[CallbackMessage] = None
