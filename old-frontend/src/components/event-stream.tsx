import {
  For,
  Show,
  createEffect,
  createSignal,
  type Component,
} from "solid-js";
import type { AnimeEvent, ProcessingStatus } from "../types";
import { eventStatusClass } from "../lib/ui";

interface Props {
  events: Array<{ seq: number; event: AnimeEvent }>;
  status: "idle" | "connecting" | "open" | "closed" | "done";
  terminal: ProcessingStatus | null;
  selectedId: string | null;
}

export const EventStream: Component<Props> = (props) => {
  let container: HTMLDivElement | undefined;
  const [autoScroll, setAutoScroll] = createSignal(true);

  createEffect(() => {events: props.events}, (value) => {
    // props.events.length; // track
    if (!autoScroll() || !container) return;
    queueMicrotask(() => {
      if (container) container.scrollTop = container.scrollHeight;
    });
  });

  const onScroll = () => {
    if (!container) return;
    const near =
      container.scrollHeight - container.scrollTop - container.clientHeight < 40;
    setAutoScroll(near);
  };

  const statusLabel = () => {
    switch (props.status) {
      case "idle":
        return "Select a job to stream its events.";
      case "connecting":
        return "Connecting…";
      case "open":
        return "Streaming.";
      case "closed":
        return "Disconnected — reconnecting…";
      case "done":
        return `Stream ended (${props.terminal ?? "closed"}).`;
    }
  };

  return (
    <aside class="rounded-[10px] border border-line bg-panel p-3.5">
      <h2 class="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
        Event stream{" "}
        {props.selectedId && (
          <code class="normal-case text-fg">· {props.selectedId}</code>
        )}
      </h2>
      <p class="mb-2.5 text-xs text-muted">{statusLabel()}</p>

      <div
        ref={container}
        class="max-h-[60vh] overflow-auto rounded-lg border border-line bg-panel-3 p-2"
        onScroll={onScroll}
      >
        <Show
          when={props.events.length > 0}
          fallback={<p class="text-xs text-muted">—</p>}
        >
          <For each={props.events}>
            {(item) => {
              const data = item.event.data;
              return (
                <div class="border-b border-[#1a212b] px-1.5 py-1 text-xs last:border-b-0">
                  <span class="mr-1.5 text-[#3f4956]">#{item.seq}</span>
                  <span class={eventStatusClass(item.event.status)}>
                    {item.event.status}
                  </span>
                  <Show when={data}>
                    <span>
                      {data!.stage} {data!.frame}/{data!.total_frames} (
                      {Math.round((data!.progress ?? 0) * 100)}%)
                    </span>
                  </Show>
                </div>
              );
            }}
          </For>
        </Show>
      </div>
    </aside>
  );
};