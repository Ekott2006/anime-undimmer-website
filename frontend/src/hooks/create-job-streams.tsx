import { createEffect, createSignal, onCleanup, type Accessor } from "solid-js";
import { createStore, produce } from "solid-js/store";
import { TERMINAL_STATUSES, type AnimeEvent, type ProcessingStatus } from "../types";

export interface StreamState {
  events: Array<{ seq: number; event: AnimeEvent }>;
  status: "idle" | "connecting" | "open" | "closed" | "done";
  terminal: ProcessingStatus | null;
  error: string | null;
}

/**
 * Streams every AnimeEvent for `jobId` over `/ws/jobs/{id}?since=N`.
 *
 * Invariants:
 *   - lastSeq starts at -1 => first request is ?since=0
 *   - each received event increments lastSeq
 *   - on unexpected close, reconnect from lastSeq + 1 (no gaps, no dups)
 *   - once a terminal event arrives, stop reconnecting
 */
export function createJobStream(jobId: Accessor<string | null>) {
  const [events, setEvents] = createStore<StreamState["events"]>([]);
  const [status, setStatus] = createSignal<StreamState["status"]>("idle");
  const [terminal, setTerminal] = createSignal<ProcessingStatus | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  let ws: WebSocket | null = null;
  let retryTimer: number | null = null;
  let lastSeq = -1;
  let stopped = false;

  function closeSocket() {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (ws) {
      ws.onclose = null;
      ws.onerror = null;
      ws.onmessage = null;
      ws.onopen = null;
      ws.close();
      ws = null;
    }
  }

  function connect(id: string) {
    if (stopped) return;
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const since = lastSeq + 1;
    const url = `${proto}//${location.host}/ws/jobs/${id}?since=${since}`;

    setStatus("connecting");
    ws = new WebSocket(url);

    ws.onopen = () => setStatus("open");

    ws.onmessage = (ev) => {
      let event: AnimeEvent;
      try {
        event = JSON.parse(ev.data) as AnimeEvent;
      } catch {
        return;
      }
      lastSeq += 1;
      setEvents(produce((list) => { list.push({ seq: lastSeq, event }); }));

      if (TERMINAL_STATUSES.has(event.status)) {
        setTerminal(event.status);
        stopped = true;
      }
    };

    ws.onerror = () => setError("websocket error");

    ws.onclose = () => {
      ws = null;
      if (stopped || terminal() !== null) {
        setStatus("done");
        return;
      }
      setStatus("closed");
      retryTimer = window.setTimeout(() => connect(id), 1000);
    };
  }

  createEffect(() => {
    const id = jobId();

    // reset for the new selection
    stopped = false;
    closeSocket();
    setEvents(produce((list) => { list.length = 0; }));
    setTerminal(null);
    setError(null);
    lastSeq = -1;

    if (!id) {
      setStatus("idle");
      return;
    }
    connect(id);

    onCleanup(() => {
      stopped = true;
      closeSocket();
    });
  });

  return { events, status, terminal, error } as const;
}