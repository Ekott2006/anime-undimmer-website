import threading
from dataclasses import dataclass, field, replace
from threading import Event
from typing import Dict, List, Optional
from uuid import uuid4

from dataclasses_json import DataClassJsonMixin

from backend.models import Job, JobUpdate, ProcessingStatus, JobStatus
from backend.realtime.broadcaster import (
    Broadcaster,
    BroadcasterJobData,
    BroadcasterEventData,
)


@dataclass
class StoreRecord[TData, TEvent](DataClassJsonMixin):
    job: Job[TData, TEvent]
    cancel_event: threading.Event = field(default_factory=threading.Event)


class Store[TData, TEvent]:
    def __init__(self, broadcaster: Broadcaster[TData, TEvent]) -> None:
        self.broadcaster = broadcaster
        self.jobs: Dict[str, StoreRecord[TData, TEvent]] = {}
        self._lock = threading.RLock()

    def create(self, payload: TData) -> str:
        job_id = uuid4().hex[:8]
        job = Job[TData, TEvent](id=job_id, data=payload)

        with self._lock:
            self.jobs[job_id] = StoreRecord[TData, TEvent](job=job)
            event_data = BroadcasterJobData[TData, TEvent](job, JobStatus.CREATED)

        self.broadcaster.mark(event_data)
        return job_id

    def update_payload(self, job_id: str, payload: TData) -> Optional[TData]:
        with self._lock:
            record = self.jobs.get(job_id)

            if record is None or record.job.status != ProcessingStatus.QUEUED:
                return None

            record.job.data = payload

            event_data = BroadcasterJobData[TData, TEvent](record.job, JobStatus.EDITED)
            self.broadcaster.mark(event_data)

            return payload

    def update(self, job_id: str, patch: JobUpdate[TEvent]) -> bool:
        with self._lock:
            record = self.jobs.get(job_id)
            if record is None:
                return False

            next_events = (
                [*record.job.events, patch.event]
                if patch.event is not None
                else list(record.job.events)
            )
            next_status = (
                patch.status if patch.status is not None else record.job.status
            )
            next_started_at = (
                patch.started_at
                if patch.started_at is not None
                else record.job.started_at
            )
            next_finished_at = (
                patch.finished_at
                if patch.finished_at is not None
                else record.job.finished_at
            )

            record.job = replace(
                record.job,
                events=next_events,
                status=next_status,
                started_at=next_started_at,
                finished_at=next_finished_at,
            )

            event_data = BroadcasterEventData[TEvent](
                status=next_status,
                job_id=job_id,
                event=patch.event,
                started_at=next_started_at,
                finished_at=next_finished_at,
            )

        self.broadcaster.mark(event_data)
        return True

    def cancel(self, job_id: str) -> bool:
        with self._lock:
            record = self.jobs.get(job_id)

            if record is None or record.job.status not in (
                ProcessingStatus.QUEUED,
                ProcessingStatus.RUNNING,
            ):
                return False

            record.cancel_event.set()
            event_data = BroadcasterJobData[TData, TEvent](
                record.job,
                JobStatus.CANCELLED,
            )
            self.broadcaster.mark(event_data)
            return True

    def delete(self, job_id: str) -> bool:
        with self._lock:
            job = self.get_job(job_id)
            if job is None:
                return False

            # Reuse cancel logic under the same reentrant lock before removing
            self.cancel(job.id)
            self.jobs.pop(job.id, None)

            event_data = BroadcasterJobData[TData, TEvent](
                job,
                JobStatus.DELETED,
            )
            self.broadcaster.mark(event_data)

            return True

    def get_all(self) -> List[Job[TData, TEvent]]:
        with self._lock:
            jobs = [record.job for record in self.jobs.values()]
        return sorted(jobs, key=lambda j: j.created_at)

    def get_record(self, job_id: str) -> Optional[StoreRecord[TData, TEvent]]:
        with self._lock:
            return self.jobs.get(job_id)

    def get_job(self, job_id: str) -> Optional[Job[TData, TEvent]]:
        with self._lock:
            record = self.jobs.get(job_id)
            return record.job if record is not None else None

    def get_event(self, job_id: str) -> Event | None:
        with self._lock:
            record = self.jobs.get(job_id)
            return record.cancel_event if record is not None else None

    def is_cancelled(self, job_id: str) -> bool:
        with self._lock:
            record = self.jobs.get(job_id)
            if record is None:
                return False
            return record.cancel_event.is_set()

    def job_exists(self, job_id: str) -> bool:
        with self._lock:
            return job_id in self.jobs
