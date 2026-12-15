from pathlib import Path
from urllib.parse import urljoin, quote

from backend.utils.constants import PUBLIC_BASE_URL

ALLOWED_SUBDIRS = {"uploads", "output"}


def to_asset_url(
    file_path: str | Path,
    base_url: str = PUBLIC_BASE_URL,
    allowed_subdirs=None,
) -> str:
    # Normalize mixed or platform-specific separators via Path
    if allowed_subdirs is None:
        allowed_subdirs = ALLOWED_SUBDIRS
    resolved_file = Path(file_path).resolve()
    parts = resolved_file.parts

    # Find the last 'backend' directory segment so nested paths stay anchored
    backend_indices = [i for i, part in enumerate(parts) if part.lower() == "backend"]
    if not backend_indices:
        raise ValueError(f"Path does not contain a 'backend' directory: {file_path}")

    sub_parts = parts[backend_indices[-1] + 1 :]
    if len(sub_parts) < 2 or sub_parts[0] not in allowed_subdirs:
        raise ValueError(
            f"Expected path under {sorted(allowed_subdirs)} inside 'backend', got: {file_path}"
        )

    encoded_subpath = "/".join(quote(part) for part in sub_parts)
    clean_base = base_url.strip().rstrip("/")
    return urljoin(f"{clean_base}/", encoded_subpath)
