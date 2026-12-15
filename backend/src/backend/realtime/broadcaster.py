from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass
from typing import Any, Dict, Set, Union, Optional

from dataclasses_json import DataClassJsonMixin

from backend.realtime.connection_manager import ConnectionManager
from backend.models import (
    ProcessingStatus,
    WebsocketEventsMessage,
    Status,
    Job,
    JobStatus,
)

log = logging.getLogger("broadcaster")


@dataclass
class BroadcasterEventData[TEvent](DataClassJsonMixin):
    status: ProcessingStatus
    job_id: str
    event: TEvent | None
    started_at: Optional[float] = None
    finished_at: Optional[float] = None


@dataclass
class BroadcasterJobData[TData, TEvent](DataClassJsonMixin):
    job: Job[TData, TEvent]
    status: JobStatus


type BroadcasterData[TData, TEvent] = Union[
    BroadcasterEventData[TEvent], BroadcasterJobData[TData, TEvent]
]


class Broadcaster[TData, TEvent]:
    """
    Debounces / coalesces tick updates.
    """

    def __init__(self, manager: ConnectionManager, interval: float = 0.1) -> None:
        self._manager = manager
        self._interval = interval
        # self._dirty: Set[str] = set()
        # self._states: Dict[str, list[BroadcasterData[TData, TEvent]]] = {}
        self._states: list[BroadcasterData[TData, TEvent]] = []
        self._marked = 0
        self._flushed = 0

    def mark(self, data: BroadcasterData[TData, TEvent]) -> None:
        self._states.append(data)
        self._marked += 1
        # self._dirty.add(data.job_id)
        # state = self._states.get(data.job_id)

        # if state is None:
        #     self._states[data.job_id] = []
        #
        # self._states[data.job_id].append(data)

    @property
    def stats(self) -> Dict[str, Any]:
        return {
            "tick_marks": self._marked,
            "flushed_messages": self._flushed,
            "interval_ms": int(self._interval * 1000),
        }

    async def run(self) -> None:
        while True:
            await asyncio.sleep(self._interval)
            if len(self._states) == 0:
                continue

            states, self._states = self._states, []
            await self._manager.broadcast(WebsocketEventsMessage(states))
            self._flushed += len(states)
