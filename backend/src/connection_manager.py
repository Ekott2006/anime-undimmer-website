from __future__ import annotations

import asyncio
import json
import logging
from dataclasses import dataclass
from typing import Any, Dict, Optional, Set

from dataclasses_json import DataClassJsonMixin
from fastapi import WebSocket
from fontTools.misc.cython import returns

from models import WebsocketMessage, WebsocketEventsMessage

log = logging.getLogger("connection_manager")


class ConnectionManager:
    """Global listeners + per-job listeners."""

    def __init__(self) -> None:
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._global: Set[WebSocket] = set()
        self._by_job: Dict[str, Set[WebSocket]] = {}

    def bind_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    # ------------------------------------------------------------ connect
    async def connect_global(self, ws: WebSocket) -> None:
        await ws.accept()
        self._global.add(ws)

    async def connect_job(self, ws: WebSocket, job_id: str) -> None:
        await ws.accept()
        self._by_job.setdefault(job_id, set()).add(ws)

    def disconnect(self, ws: WebSocket, job_id: Optional[str] = None) -> None:
        self._global.discard(ws)
        if job_id is not None:
            bucket = self._by_job.get(job_id)
            if bucket is not None:
                bucket.discard(ws)
                if not bucket:
                    self._by_job.pop(job_id, None)

    # ---------------------------------------------------------- broadcast
    async def broadcast(
        self, payload: WebsocketMessage, job_id: Optional[str] = None
    ) -> None:
        targets = list(self._global)
        if job_id is not None:
            targets += list(self._by_job.get(job_id, ()))

        seen: Set[int] = set()
        for ws in targets:
            if id(ws) in seen:
                continue
            seen.add(id(ws))
            try:
                await self.send_json(ws, payload)
            except Exception:
                self.disconnect(ws, job_id)

    def broadcast_threadsafe(
        self, payload: WebsocketMessage, job_id: Optional[str] = None
    ) -> None:
        loop = self._loop
        if loop is None or loop.is_closed():
            return
        try:
            asyncio.run_coroutine_threadsafe(self.broadcast(payload, job_id), loop)
        except RuntimeError:
            pass

    # FIXME: A little work here
    @staticmethod
    async def send_json(ws: WebSocket, payload: WebsocketMessage):
        if isinstance(payload, WebsocketEventsMessage):
            await ws.send_json(payload.to_json())
            return
        await ws.send_json(payload.to_json())
