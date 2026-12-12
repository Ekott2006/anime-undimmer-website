from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass
from typing import Any, Dict, Set

from dataclasses_json import DataClassJsonMixin

from connection_manager import ConnectionManager
from models import ProcessingStatus, WebsocketEventsMessage

log = logging.getLogger("broadcaster")


@dataclass
class BroadcasterEventData[TEvent](DataClassJsonMixin):
    status: ProcessingStatus
    job_id: str
    event: TEvent | None


class Broadcaster[TEvent]:
    """
    Debounces / coalesces tick updates.
    """

    def __init__(self, manager: ConnectionManager, interval: float = 0.1) -> None:
        self._manager = manager
        self._interval = interval
        self._dirty: Set[str] = set()
        self._states: Dict[str, list[BroadcasterEventData[TEvent]]] = {}
        self._marked = 0
        self._flushed = 0

    def mark(self, data: BroadcasterEventData[TEvent]) -> None:
        self._dirty.add(data.job_id)
        self._marked += 1
        state = self._states.get(data.job_id)

        if state is None:
            self._states[data.job_id] = []

        self._states[data.job_id].append(data)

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
            if not self._dirty:
                continue
            dirty, self._dirty = self._dirty, set()  # atomic swap
            for job_id in dirty:
                events = self._states.get(job_id)

                if events is None:
                    continue
                await self._manager.broadcast(WebsocketEventsMessage(events))
                self._flushed += 1

            self._states = {}
