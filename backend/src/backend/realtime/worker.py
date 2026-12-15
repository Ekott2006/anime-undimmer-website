import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Callable, Protocol

from backend.realtime.broadcaster import Broadcaster
from backend.models import ProcessingStatus
from backend.realtime.store import JobUpdate, Store

log = logging.getLogger("worker")


class RunBlockingFn[TData, TEvent](Protocol):
    def __call__(
        self,
        callback: Callable[[TEvent], None],
        cancel_event: threading.Event | None,
        args: TData,
    ) -> None: ...


class Worker[TData, TEvent]:
    def __init__(
        self,
        store: Store[TData, TEvent],
        blocking_fn: RunBlockingFn[TData, TEvent],
        broadcaster: Broadcaster[TData, TEvent],
    ) -> None:
        self._store = store
        self._broadcaster = broadcaster
        # self._emit = emit
        self._executor = ThreadPoolExecutor(
            max_workers=1, thread_name_prefix="sync-job"
        )
        self._blocking_fn = blocking_fn

    def submit(self, job_id: str) -> None:
        self._executor.submit(self._run, job_id)

    def shutdown(self) -> None:
        self._executor.shutdown(wait=False, cancel_futures=True)

    def _run(self, job_id: str) -> None:
        job = self._store.get_job(job_id)

        if job is None:
            return
        if self._store.is_cancelled(job_id):
            self._store.update(
                job.id,
                JobUpdate(status=ProcessingStatus.CANCELLED, finished_at=time.time()),
            )
            return

        self._store.update(
            job.id, JobUpdate(status=ProcessingStatus.RUNNING, started_at=time.time())
        )

        def callback(event: TEvent) -> None:
            if job is None:
                return
            self._store.update(
                job.id, JobUpdate(status=ProcessingStatus.RUNNING, event=event)
            )

        try:
            self._blocking_fn(
                callback=callback,
                cancel_event=self._store.get_event(job_id),
                args=job.data,
            )
            self._store.update(
                job.id,
                JobUpdate(status=ProcessingStatus.COMPLETED, finished_at=time.time()),
            )

        except Exception as exc:
            log.exception("job %s failed", job_id)
            log.exception(exc)
            self._store.update(
                job.id,
                JobUpdate(status=ProcessingStatus.FAILED, finished_at=time.time()),
            )
        finally:
            log.info("FINISHED WHATEVER IT MEANS: %s", job)
