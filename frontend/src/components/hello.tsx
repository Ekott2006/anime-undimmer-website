import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
} from "solid-js";
import type * as v from "valibot";
import { Job, CallbackMessage, ProgressMessage, BroadcasterEventData } from "~/websocket/utils";

interface ProgressEntry {
  id: string | number;
  value: number;
  description?: string | null;
  status: Job["status"];
  updatedAt: number;
  updatesCount: number;
}

export interface JobDetailsProps {
  job: Job;
  /** Optional resolver if `data.thumbnail` is a relative filename or backend asset path */
  resolveThumbnailUrl?: (thumbnail: string) => string;
  /** Optional resolver for `Download` event links */
  resolveDownloadUrl?: (link: string) => string;
  /** Optional action callbacks */
  onRetry?: (jobId: string) => void;
  onCancel?: (jobId: string) => void;
}

function isProgressEvent(
  event: CallbackMessage | null | undefined,
): event is ProgressMessage & { type?: "Progress" } {
  return (
    !!event &&
    "value" in event &&
    typeof event.value === "number" &&
    "id" in event &&
    (event.type === "Progress" || event.type === undefined)
  );
}

function isDownloadEvent(
  event: CallbackMessage | null | undefined,
): event is Extract<CallbackMessage, { link: string }> {
  return !!event && "link" in event && typeof event.link === "string";
}

function isErrorEvent(
  event: CallbackMessage | null | undefined,
): event is Extract<CallbackMessage, { message: string }> {
  return !!event && "message" in event && typeof event.message === "string";
}

function isBasicEvent(
  event: CallbackMessage | null | undefined,
): event is Extract<CallbackMessage, { text: string }> {
  return !!event && "text" in event && typeof event.text === "string";
}

function formatEpoch(ts: number | null | undefined): string {
  if (ts == null) return "—";
  // Supports Unix seconds (float/int) or ms if > 1e12
  const ms = ts > 1e12 ? ts : ts * 1000;
  return new Date(ms).toLocaleString();
}

function formatDuration(
  startedAt: number | null,
  finishedAt: number | null,
): string {
  if (startedAt == null) return "Not started";
  const startMs = startedAt > 1e12 ? startedAt : startedAt * 1000;
  const endMs =
    finishedAt != null
      ? finishedAt > 1e12
        ? finishedAt
        : finishedAt * 1000
      : Date.now();
  const seconds = Math.max(0, (endMs - startMs) / 1000);
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const mins = Math.floor(seconds / 60);
  const rem = (seconds % 60).toFixed(0);
  return `${mins}m ${rem}s`;
}

function clampPercent(value: number): number {
  // Normalize 0..1 floats if needed, or clamp 0..100 percentages
  const pct = value > 0 && value <= 1 ? value * 100 : value;
  return Math.max(0, Math.min(100, pct));
}

function statusBadgeClasses(status: Job["status"]): string {
  switch (status) {
    case "completed":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case "running":
      return "bg-sky-500/15 text-sky-300 border-sky-500/30";
    case "queued":
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    case "failed":
      return "bg-rose-500/15 text-rose-300 border-rose-500/30";
    case "cancelled":
      return "bg-zinc-500/15 text-zinc-300 border-zinc-500/30";
  }
}

export function JobDetails(props: JobDetailsProps) {
  let feedContainerRef: HTMLDivElement | undefined;
  const [autoScrollEnabled, setAutoScrollEnabled] = createSignal(true);
  const [thumbnailError, setThumbnailError] = createSignal(false);

  // Reset thumbnail error state whenever `data.thumbnail` changes
  createEffect(
      () => props.job.data.thumbnail,
      () => {
           setThumbnailError(false);
      },
  );

  const thumbnailSrc = createMemo(() => {
    const raw = props.job.data.thumbnail;
    if (!raw || thumbnailError()) return null;
    return props.resolveThumbnailUrl ? props.resolveThumbnailUrl(raw) : raw;
  });

  // Aggregate progress channels by `event.id` so updates with the same `id` update in place
  const progressMap = createMemo(() => {
    const map = new Map<string, ProgressEntry>();

    props.job.events.forEach((item, index) => {
      if (!item || !isProgressEvent(item.event)) return;
      const key = String(item.event.id);
      const prev = map.get(key);

      map.set(key, {
        id: item.event.id,
        value: item.event.value,
        description: item.event.description,
        status: item.status,
        updatedAt: index,
        updatesCount: prev ? prev.updatesCount + 1 : 1,
      });
    });

    return map;
  });

  const progressEntries = createMemo(() => Array.from(progressMap().values()));

  // Overall progress average across active/known progress IDs
  const overallProgress = createMemo(() => {
    const entries = progressEntries();
    if (entries.length === 0) return null;
    const sum = entries.reduce((acc, entry) => acc + clampPercent(entry.value), 0);
    return sum / entries.length;
  });

  const nonNullEvents = createMemo(() =>
    props.job.events
      .map((item, idx) => ({ item, idx }))
      .filter(
        (entry): entry is { item: BroadcasterEventData; idx: number } =>
          entry.item != null,
      ),
  );

  function handleFeedScroll() {
    if (!feedContainerRef) return;
    const distanceFromBottom =
      feedContainerRef.scrollHeight -
      feedContainerRef.scrollTop -
      feedContainerRef.clientHeight;
    // Stay locked to bottom if within 48px of the end; unlock if user scrolls up
    setAutoScrollEnabled(distanceFromBottom <= 48);
  }

  function scrollToBottom(behavior: ScrollBehavior = "smooth") {
    if (!feedContainerRef) return;
    feedContainerRef.scrollTo({
      top: feedContainerRef.scrollHeight,
      behavior,
    });
  }

  // Auto-scroll to end when events list length changes and auto-scroll is active
  createEffect(() => props.job.events.length,
      (_len, prevLen) => {
        if (!autoScrollEnabled()) return;
        const instant = prevLen === undefined;
        requestAnimationFrame(() => scrollToBottom(instant ? "auto" : "smooth"));
      },
    )
  

  return (
    <section class="mx-auto flex max-w-6xl flex-col gap-6 rounded-xl border border-zinc-800 bg-zinc-950 p-6 text-zinc-100 shadow-xl">
      {/* Header */}
      <header class="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-5">
        <div class="space-y-1.5">
          <div class="flex flex-wrap items-center gap-3">
            <h1 class="text-xl font-semibold tracking-tight text-white">
              Job <span class="font-mono text-violet-400">#{props.job.id}</span>
            </h1>
            <span
              class={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${statusBadgeClasses(
                props.job.status,
              )}`}
            >
              {props.job.status}
            </span>
            <span class="rounded-md bg-zinc-900 px-2 py-0.5 font-mono text-xs text-zinc-400">
              {props.job.events.length} raw slots ({nonNullEvents().length} events)
            </span>
          </div>
          <p class="text-sm text-zinc-400">
            Output name:{" "}
            <span class="font-medium text-zinc-200">{props.job.data.output_file}</span>
          </p>
        </div>

        <div class="flex items-center gap-2">
          <Show when={props.job.status === "running" && props.onCancel}>
            <button
              type="button"
              onClick={() => props.onCancel?.(props.job.id)}
              class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20"
            >
              Cancel Job
            </button>
          </Show>
          <Show
            when={
              (props.job.status === "failed" || props.job.status === "cancelled") &&
              props.onRetry
            }
          >
            <button
              type="button"
              onClick={() => props.onRetry?.(props.job.id)}
              class="rounded-lg border border-violet-500/40 bg-violet-600/20 px-3 py-1.5 text-xs font-medium text-violet-200 transition hover:bg-violet-600/30"
            >
              Retry Job
            </button>
          </Show>
        </div>
      </header>

      {/* Top Grid: Thumbnail + Job Info */}
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Thumbnail Card */}
        <div class="lg:col-span-4">
          <div class="flex h-full flex-col justify-between overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/60">
            <div class="relative aspect-video w-full overflow-hidden bg-zinc-900">
              <Show
                when={thumbnailSrc()}
                fallback={
                  <div class="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-zinc-500">
                    <span class="text-xs font-medium uppercase tracking-wider text-zinc-400">
                      No Thumbnail
                    </span>
                    <span class="max-w-[220px] truncate font-mono text-[11px] text-zinc-500">
                      {props.job.data.thumbnail ?? "thumbnail = null"}
                    </span>
                  </div>
                }
              >
                {(src) => (
                  <img
                    src={src()}
                    alt={`Thumbnail for ${props.job.data.output_file}`}
                    onError={() => setThumbnailError(true)}
                    class="h-full w-full object-cover"
                  />
                )}
              </Show>
            </div>

            <div class="space-y-2 border-t border-zinc-800/80 p-3.5 text-xs">
              <div class="flex items-center justify-between">
                <span class="text-zinc-400">Only Plot Mode</span>
                <span class="font-mono font-medium text-zinc-200">
                  {props.job.data.only_plot ? "true" : "false"}
                </span>
              </div>
              <div class="flex items-center justify-between gap-2">
                <span class="text-zinc-400">Custom Scene</span>
                <span class="truncate font-mono text-zinc-200">
                  {props.job.data.custom_scene ?? "none"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Metadata & Paths */}
        <div class="flex flex-col justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 lg:col-span-8">
          <dl class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div class="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
              <dt class="text-xs text-zinc-400">Created At</dt>
              <dd class="mt-1 text-xs font-medium text-zinc-100">
                {formatEpoch(props.job.created_at)}
              </dd>
            </div>
            <div class="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
              <dt class="text-xs text-zinc-400">Started At</dt>
              <dd class="mt-1 text-xs font-medium text-zinc-100">
                {formatEpoch(props.job.started_at)}
              </dd>
            </div>
            <div class="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
              <dt class="text-xs text-zinc-400">Finished / Duration</dt>
              <dd class="mt-1 text-xs font-medium text-zinc-100">
                {formatEpoch(props.job.finished_at)}
              </dd>
              <dd class="mt-0.5 font-mono text-[11px] text-zinc-400">
                {formatDuration(props.job.started_at, props.job.finished_at)}
              </dd>
            </div>
          </dl>

          <div class="space-y-3 text-xs">
            <div class="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
              <div class="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Input File
              </div>
              <div class="mt-1 break-all font-mono text-zinc-200">
                {props.job.data.input_file}
              </div>
            </div>

            <div class="rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-3">
              <div class="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Output Directory
              </div>
              <div class="mt-1 break-all font-mono text-zinc-200">
                {props.job.data.output_dir}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Progress Trackers Grouped by `id` */}
      <Show when={progressEntries().length > 0}>
        <div class="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-semibold text-white">Progress Channels</h2>
              <p class="text-xs text-zinc-400">
                Grouped by progress <code class="text-violet-300">id</code>; matching IDs update in place.
              </p>
            </div>
            <Show when={overallProgress() !== null}>
              <span class="rounded-md bg-zinc-800 px-2.5 py-1 font-mono text-xs text-zinc-200">
                Avg: {overallProgress()!.toFixed(1)}%
              </span>
            </Show>
          </div>

          <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
            <For each={progressEntries()}>
              {(entry) => {
                const pct = () => clampPercent(entry.value);
                return (
                  <div class="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950 p-3.5">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-2">
                        <span class="rounded bg-violet-500/15 px-2 py-0.5 font-mono text-xs font-medium text-violet-300">
                          id: {String(entry.id)}
                        </span>
                        <span class="font-mono text-[11px] text-zinc-500">
                          #{entry.updatesCount} updates
                        </span>
                      </div>
                      <span class="font-mono text-xs font-semibold text-white">
                        {pct().toFixed(1)}%
                      </span>
                    </div>

                    <div class="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        class="h-full rounded-full bg-violet-500 transition-all duration-200"
                        style={{ width: `${pct()}%` }}
                      />
                    </div>

                    <div class="flex items-center justify-between gap-2 text-xs text-zinc-400">
                      <span class="truncate">
                        {entry.description || "No description"}
                      </span>
                      <span class="shrink-0 font-mono text-[11px] text-zinc-500">
                        raw: {entry.value} · {entry.status}
                      </span>
                    </div>
                  </div>
                );
              }}
            </For>
          </div>
        </div>
      </Show>

      {/* Events Feed with Auto-Scroll */}
      <div class="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <h2 class="text-sm font-semibold text-white">Events Timeline</h2>
            <span class="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
              {nonNullEvents().length}
            </span>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAutoScrollEnabled((prev) => {
                  const next = !prev;
                  if (next) scrollToBottom("smooth");
                  return next;
                });
              }}
              class={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                autoScrollEnabled()
                  ? "border-violet-500/40 bg-violet-500/15 text-violet-300"
                  : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Auto-scroll: {autoScrollEnabled() ? "ON" : "OFF"}
            </button>

            <Show when={!autoScrollEnabled()}>
              <button
                type="button"
                onClick={() => {
                  setAutoScrollEnabled(true);
                  scrollToBottom("smooth");
                }}
                class="rounded-md border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-300 hover:bg-sky-500/25"
              >
                Jump to latest ↓
              </button>
            </Show>
          </div>
        </div>

        <div
          ref={feedContainerRef}
          onScroll={handleFeedScroll}
          class="max-h-96 space-y-2.5 overflow-y-auto rounded-lg border border-zinc-800/90 bg-zinc-950 p-3.5"
        >
          <Show
            when={nonNullEvents().length > 0}
            fallback={
              <div class="py-10 text-center text-xs text-zinc-500">
                No events recorded for this job yet.
              </div>
            }
          >
            <For each={nonNullEvents()}>
              {({ item, idx }) => {
                const ev = item;
                return (
                  <div class="rounded-lg border border-zinc-800/80 bg-zinc-900/60 p-3 text-xs">
                    <div class="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <div class="flex items-center gap-2">
                        <span class="font-mono text-[11px] text-zinc-500">
                          #{idx}
                        </span>
                        <span class="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-zinc-300">
                          status: {item.status}
                        </span>
                      </div>
                      <span class="font-mono text-[11px] text-zinc-500">
                        job: {item.job_id}
                      </span>
                    </div>

                    <Switch
                      fallback={
                        <div class="text-zinc-500 italic">
                          Empty event payload (`event: null`)
                        </div>
                      }
                    >
                      <Match when={isBasicEvent(ev)}>
                        {(basic) => (
                          <div class="flex items-start gap-2 text-zinc-200">
                            <span class="mt-0.5 rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                              Basic
                            </span>
                            <p class="break-all leading-relaxed">{ev.text}</p>
                          </div>
                        )}
                      </Match>

                      <Match when={isProgressEvent(ev)}>
                        {(prog) => {
                          const pct = clampPercent(prog().value);
                          return (
                            <div class="space-y-1.5">
                              <div class="flex items-center justify-between gap-2">
                                <div class="flex items-center gap-2">
                                  <span class="rounded bg-violet-500/20 px-1.5 py-0.5 font-mono text-[10px] uppercase text-violet-300">
                                    Progress
                                  </span>
                                  <span class="font-mono text-[11px] text-zinc-400">
                                    id={String(prog().id)}
                                  </span>
                                </div>
                                <span class="font-mono text-xs font-medium text-violet-300">
                                  {pct.toFixed(1)}%
                                </span>
                              </div>
                              <div class="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                                <div
                                  class="h-full rounded-full bg-violet-400"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <Show when={prog().description}>
                                <p class="text-zinc-300">{prog().description}</p>
                              </Show>
                            </div>
                          );
                        }}
                      </Match>

                      <Match when={isDownloadEvent(ev)}>
                        {(dl) => {
                          const href = props.resolveDownloadUrl
                            ? props.resolveDownloadUrl(dl().link)
                            : dl().link;
                          return (
                            <div class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-500/25 bg-emerald-500/10 p-2.5">
                              <div class="flex items-center gap-2">
                                <span class="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] uppercase text-emerald-300">
                                  Download Ready
                                </span>
                                <span class="break-all font-mono text-emerald-200">
                                  {dl().link}
                                </span>
                              </div>
                              <a
                                href={href}
                                target="_blank"
                                rel="noreferrer"
                                class="rounded bg-emerald-500 px-2.5 py-1 text-xs font-medium text-zinc-950 transition hover:bg-emerald-400"
                              >
                                Download
                              </a>
                            </div>
                          );
                        }}
                      </Match>

                      <Match when={isErrorEvent(ev)}>
                        {(err) => (
                          <div class="flex items-start gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 p-2.5 text-rose-200">
                            <span class="mt-0.5 rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] uppercase text-rose-300">
                              Error
                            </span>
                            <p class="break-words leading-relaxed">{err().message}</p>
                          </div>
                        )}
                      </Match>
                    </Switch>
                  </div>
                );
              }}
            </For>
          </Show>
        </div>
      </div>
    </section>
  );
}