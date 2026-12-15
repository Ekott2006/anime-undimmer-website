import os
import subprocess

from backend.processing.notifier import Notifier


class FfmpegHelper:
    def __init__(self, input_file: str, notifier: Notifier):
        self._notifier = notifier
        self.input_file = input_file

    def generate_thumbnail(self, output_dir: str):
        base = os.path.splitext(os.path.basename(self.input_file))[0]
        output_file = os.path.join(output_dir, f"{base}_thumbnail.jpg")

        if self._extract_embedded_cover(output_file):
            self._notifier.basic(f"✅ Extracted embedded cover to {output_file}")
            return output_file

        self._notifier.basic("ℹ️ No embedded cover found, generating thumbnail...")
        if self._generate_manual(output_file):
            self._notifier.basic(f"✅ Generated thumbnail at 10 seconds: {output_file}")
            return output_file

        self._notifier.basic("❌ Failed to generate thumbnail.")
        return None

    def _extract_embedded_cover(self, output_file: str) -> bool:
        cmd = [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-i",
            self.input_file,
            "-map",
            "0:v",
            "-map",
            "-0:V",
            "-c",
            "copy",
            output_file,
        ]
        result = subprocess.run(cmd)
        return result.returncode == 0

    def _generate_manual(self, output_file: str, seek_time: int = 1) -> bool:
        cmd = [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-ss",
            str(seek_time),
            "-i",
            self.input_file,
            "-frames:v",
            "1",
            "-q:v",
            "2",
            output_file,
        ]
        result = subprocess.run(cmd)
        return result.returncode == 0

    def get_video_title(self) -> str:
        return self._get_metadata_title() or self._get_file_basename()

    def _get_file_basename(self) -> str:
        return os.path.splitext(os.path.basename(self.input_file))[0]

    def _get_metadata_title(self) -> str | None:
        cmd = [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format_tags=title",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            self.input_file,
        ]
        result = subprocess.run(
            cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True
        )
        title = result.stdout.strip()
        return title if title else None
