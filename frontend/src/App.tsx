import {
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  type Component,
} from "solid-js";
import { createStore, produce } from "solid-js/store";
import type { Job, ServerMessage } from "./types";
import { useJobStream } from "./hooks/useJobStream";
import { JobForm } from "./components/JobForm";
import { JobList } from "./components/JobList";
import { EventStream } from "./components/EventStream";
import { cn } from "./lib/ui";

export const App: Component = () => {
  const [jobs, setJobs] = createStore<Record<string, Job>>({});
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [globalStatus, setGlobalStatus] = createSignal<
    "connecting" | "open" | "closed"
  >("connecting");

  const jobList = createMemo(() =>
    Object.values(jobs).sort((a, b) => a.created_at - b.created_at),
  );

  const stream = useJobStream(selectedId);

  onMount(() => {
    let ws: WebSocket | null = null;
    let retry: number | null = null;
    let stopped = false;

    const connect = () => {
      if (stopped) return;
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(`${proto}//${location.host}/ws/jobs`);
      setGlobalStatus("connecting");

      ws.onopen = () => setGlobalStatus("open");

      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(ev.data) as ServerMessage;
        } catch {
          return;
        }
        if (msg.type !== "snapshot") return;

        const incoming = new Map(msg.jobs.map((j) => [j.id, j]));

        setJobs(
          produce((draft) => {
            for (const [id, job] of incoming) draft[id] = job;
            for (const id of Object.keys(draft)) {
              if (!incoming.has(id)) delete draft[id];
            }
          }),
        );

        if (selectedId() && !incoming.has(selectedId()!)) {
          setSelectedId(null);
        }
      };

      ws.onclose = () => {
        ws = null;
        if (stopped) return;
        setGlobalStatus("closed");
        retry = window.setTimeout(connect, 1500);
      };
    };

    connect();

    onCleanup(() => {
      stopped = true;
      if (retry !== null) clearTimeout(retry);
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
    });
  });

  createEffect(() => {
    if (selectedId()) return;
    const running = jobList().find((j) => j.status === "running");
    if (running) setSelectedId(running.id);
  });

  return (
    <div>
      <header class="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <span
          class={cn(
            "h-2.5 w-2.5 rounded-full transition-colors",
            globalStatus() === "open" ? "bg-ok" : "bg-bad",
          )}
        />
        <h1 class="m-0 text-[15px] font-semibold">Generic Job Runner</h1>
        <span class="ml-auto text-xs text-muted">{globalStatus()}</span>
      </header>

      <main class="grid grid-cols-1 gap-4 p-4 xl:grid-cols-[340px_minmax(0,1fr)_420px]">
        <JobForm />
        <JobList
          jobs={jobList()}
          selectedId={selectedId()}
          onSelect={setSelectedId}
        />
        <EventStream
          events={stream.events}
          status={stream.status()}
          terminal={stream.terminal()}
          selectedId={selectedId()}
        />
      </main>
    </div>
  );
};