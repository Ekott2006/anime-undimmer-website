from __future__ import annotations

import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable, Generic, Optional, TypeVar

from store import GenericJobStore
from models import ProcessingStatus


ArgsT = TypeVar("ArgsT")
EventT = TypeVar("EventT")


class GenericRunner(Generic[ArgsT, EventT]):
    """
    Runs blocking process functions serially on a single thread.

    The process function signature:

        process_fn(args, emit, cancel_event) -> dict

    It calls emit(data) for every callback; the runner wraps each data
    payload into an EventT via `make_event(status, data)` and appends it
    to the store's event log before notifying subscribers.
    """

    def __init__(
        self,
        store: GenericJobStore,
        process_fn: Callable[[ArgsT, Callable[[Any], None], threading.Event], dict],
        make_event: Callable[[ProcessingStatus, Any], EventT],
        progress_of: Callable[[EventT], Optional[float]],
        on_event: Callable[[str], None],
        on_job_change: Callable[[str], None],
    ) -> None:
        self._store = store
        self._process_fn = process_fn
        self._make_event = make_event
        self._progress_of = progress_of
        self._on_event = on_event
        self._on_job_change = on_job_change
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="job")

    def submit(self, job_id: str) -> None:
        self._executor.submit(self._run, job_id)

    def shutdown(self) -> None:
        self._executor.shutdown(wait=False, cancel_futures=True)

    def _run(self, job_id: str) -> None:
        store = self._store
        job = store.get(job_id)
        cancel = store.cancel_event(job_id)
        if job is None or cancel is None:
            return

        if cancel.is_set():
            self._finish(job_id, ProcessingStatus.CANCELLED, "cancelled before start")
            return

        store.update(job_id, status=ProcessingStatus.RUNNING,
                     started_at=time.time(), message="running")
        self._on_job_change(job_id)

        def emit(data: Any) -> None:
            event = self._make_event(ProcessingStatus.RUNNING, data)
            store.append_event(job_id, event)
            progress = self._progress_of(event)
            if progress is not None:
                store.update(job_id, progress=progress)
            self._on_event(job_id)

        try:
            result = self._process_fn(job.args, emit, cancel)
            if cancel.is_set():
                self._finish(job_id, ProcessingStatus.CANCELLED, "cancelled", result=result)
            else:
                self._finish(job_id, ProcessingStatus.COMPLETED, "completed", result=result)
        except Exception as exc:                              # noqa: BLE001
            logging.exception("job %s failed", job_id)
            self._finish(job_id, ProcessingStatus.FAILED, "failed", error=str(exc))

    def _finish(
        self,
        job_id: str,
        status: ProcessingStatus,
        message: str,
        result: Optional[dict] = None,
        error: Optional[str] = None,
    ) -> None:
        store = self._store
        # Append the terminal event FIRST. WS handlers use
        # (status in TERMINAL and last_seq + 1 >= event_count) to decide when
        # to close, so the event must exist before the status flips.
        store.append_event(job_id, self._make_event(status, None))
        fields: dict = dict(status=status, finished_at=time.time(), message=message)
        if result is not None:
            fields["result"] = result
        if error is not None:
            fields["error"] = error
        if status == ProcessingStatus.COMPLETED:
            fields["progress"] = 1.0
        store.update(job_id, **fields)
        self._on_job_change(job_id)