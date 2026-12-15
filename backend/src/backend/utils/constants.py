import os
from pathlib import Path

ONE_DAY_IN_SECONDS = 24 * 60 * 60  # 86,400 seconds (24 hours)
PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
UPLOAD_DIR = Path(PROJECT_ROOT, "uploads")
OUTPUT_DIR = Path(PROJECT_ROOT, "output")
PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "http://localhost:8000").rstrip("/")
