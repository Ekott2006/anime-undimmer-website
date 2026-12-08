import subprocess
from typing import Optional

from models import (
    ProgressMessage,
    BasicMessage,
    ErrorMessage,
    DownloadMessage,
    CustomCallback,
    CallbackMessage,
)


class Notifier:
    def __init__(self, callback: Optional[CustomCallback] = None) -> None:
        self._callback: CustomCallback = callback or (lambda _: None)

    def _emit(self, message: CallbackMessage) -> None:
        if self._callback is not None:
            self._callback(message)

    # --- Standard message notifications ---

    def progress(
        self,
        progress_id: str,
        value: float,
        description: Optional[str] = None,
    ) -> None:
        self._emit(
            ProgressMessage(id=progress_id, value=value, description=description)
        )

    def basic(self, text: str | int) -> None:
        self._emit(BasicMessage(text=str(text)))

    def error(self, text: str | int) -> None:
        self._emit(ErrorMessage(message=str(text)))

    def download(self, link: str | int) -> None:
        self._emit(DownloadMessage(link=str(link)))

    # --- Subprocess / FFmpeg streaming ---

    def stream_ffmpeg(self, command: list[str]) -> int:
        with subprocess.Popen(
            command,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        ) as process:
            assert process.stdout is not None
            for line in process.stdout:
                self.basic(f"FFMPEG: {line.strip()}")

        return process.returncode
