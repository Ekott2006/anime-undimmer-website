from __future__ import annotations

import asyncio
import threading
import time
import uuid
from collections import deque
from dataclasses import dataclass
from typing import Any, Callable, Generic, Optional, TypeVar

from models import TERMINAL, ProcessingStatus


ArgsT = TypeVar("ArgsT")
EventT = TypeVar("EventT")


@dataclass
class Job:
    id: str
    args: Any                     # ArgsT at runtime
    status: ProcessingStatus = ProcessingStatus.QUEUED
    progress: float = 0.0
    message: str = "queued"
    result: Optional[dict] = None
    error: Optional[str] = None
    created_at: float = 0.0
    started_at: Optional[float] = None
    finished_at: Optional[float] = None
    event_count: int = 0


class GenericJobStore(Generic[ArgsT, EventT]):
    """
    Holds jobs + an append-only event log per job.

    Every event is kept (deque with maxlen=None) so a client that asks for
    ?since=0 replays the full history.  Pass max_events_per_job to bound
    memory at the cost of losing old events.

    All methods are safe from any thread.
    """

    def __init__(
        self,
        job_to_dict_fn: Callable[[Job], dict],
        max_events_per_job: Optional[int] = None,
    ) -> None:
        self._jobs: dict[str, Job] = {}
        self._events: dict[str, deque] = {}
        self._next_seq: dict[str, int] = {}
        self._cancel: dict[str, threading.Event] = {}
        self._lock = threading.RLock()
        self._job_to_dict = job_to_dict_fn
        self._max = max_events_per_job

    # ---------------------------------------------------------------- create
    def create(self, args: ArgsT) -> Job:
        with self._lock:
            job = Job(id=uuid.uuid4().hex[:8], args=args, created_at=time.time())
            self._jobs[job.id] = job
            self._events[job.id] = deque(maxlen=self._max)
            self._next_seq[job.id] = 0
            self._cancel[job.id] = threading.Event()
            return job

    # ------------------------------------------------------------------ read
    def get(self, job_id: str) -> Optional[Job]:
        with self._lock:
            return self._jobs.get(job_id)

    def all(self) -> list[Job]:
        with self._lock:
            return sorted(self._jobs.values(), key=lambda j: j.created_at)

    def events_since(
        self, job_id: str, since: int, limit: Optional[int] = None
    ) -> list[tuple[int, EventT]]:
        with self._lock:
            log = self._events.get(job_id)
            if log is None:
                return []
            out: list[tuple[int, EventT]] = []
            for seq, event in log:
                if seq >= since:
                    out.append((seq, event))
                    if limit and len(out) >= limit:
                        break
            return out

    # ----------------------------------------------------------------- write
    def update(self, job_id: str, **fields: Any) -> Optional[Job]:
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                return None
            for k, v in fields.items():
                setattr(job, k, v)
            return job

    def append_event(self, job_id: str, event: EventT) -> int:
        with self._lock:
            log = self._events.get(job_id)
            if log is None:
                raise KeyError(job_id)
            seq = self._next_seq[job_id]
            self._next_seq[job_id] = seq + 1
            log.append((seq, event))
            job = self._jobs.get(job_id)
            if job is not None:
                job.event_count = seq + 1
            return seq

    def delete(self, job_id: str) -> bool:
        with self._lock:
            ev = self._cancel.pop(job_id, None)
            if ev is not None:
                ev.set()
            self._events.pop(job_id, None)
            self._next_seq.pop(job_id, None)
            return self._jobs.pop(job_id, None) is not None

    # ------------------------------------------------------------ cancelling
    def cancel_event(self, job_id: str) -> Optional[threading.Event]:
        with self._lock:
            return self._cancel.get(job_id)

    def request_cancel(self, job_id: str) -> bool:
        with self._lock:
            ev = self._cancel.get(job_id)
            if ev is None:
                return False
            ev.set()
            return True

    # ------------------------------------------------------------- serialize
    def to_dict(self, job: Job) -> dict:
        return self._job_to_dict(job)


class EventSignal:
    """
    Pub/sub bridge: worker thread → main event loop → WS subscribers.

    Subscribers wait on a per-job asyncio.Event; notify() schedules a
    coroutine on the loop that sets it.  All accesses to _subs happen on
    the loop thread (subscribe/unsubscribe are called from WS handlers).
    """

    def __init__(self) -> None:
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._subs: dict[str, set[asyncio.Event]] = {}

    def bind_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    def notify(self, job_id: str) -> None:
        loop = self._loop
        if loop is None or loop.is_closed():
            return
        try:
            asyncio.run_coroutine_threadsafe(self._notify(job_id), loop)
        except RuntimeError:
            pass

    async def _notify(self, job_id: str) -> None:
        for ev in list(self._subs.get(job_id, ())):
            ev.set()

    def subscribe(self, job_id: str) -> asyncio.Event:
        ev = asyncio.Event()
        self._subs.setdefault(job_id, set()).add(ev)
        return ev

    def unsubscribe(self, job_id: str, ev: asyncio.Event) -> None:
        bucket = self._subs.get(job_id)
        if bucket is not None:
            bucket.discard(ev)
            if not bucket:
                self._subs.pop(job_id, None)