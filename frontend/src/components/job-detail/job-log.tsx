import { createMemo } from "solid-js";
import { CallbackMessage } from "~/websocket/utils";


export type ProgressState = { value: number; description: string | null };

/**
 * Rows are intentionally "thin": a progress row only carries its key.
 * The live numbers live in a separate map, so when progress #3 goes 40% -> 41%
 * the row object stays the same and the bar animates instead of remounting.
 */
export type LogLine =
    | { key: string; kind: "basic"; text: string }
    | { key: string; kind: "error"; message: string }
    | { key: string; kind: "download"; link: string }
    | { key: string; kind: "progress" };

export function narrow<K extends LogLine["kind"]>(line: LogLine, kind: K) {
    return line.kind === kind ? (line as Extract<LogLine, { kind: K }>) : false;
}

function sameLine(a: LogLine, b: LogLine) {
    return JSON.stringify(a) === JSON.stringify(b);
}

export function createLogModel(events: () => readonly CallbackMessage[]) {
    // identity cache so <For> keeps DOM nodes between recomputes
    const cache = new Map<string, LogLine>();
    const reuse = (line: LogLine) => {
        const prev = cache.get(line.key);
        if (prev && sameLine(prev, line)) return prev;
        cache.set(line.key, line);
        return line;
    };

    const model = createMemo(() => {
        const lines: LogLine[] = [];
        const progress = new Map<string, ProgressState>();
        let latest: ProgressState | null = null;

        events().forEach((e, i) => {
            switch (e.type) {
                case "Progress": {
                    const key = `p:${e.id}`;
                    const state = { value: e.value, description: e.description ?? null };
                    // first time we see this id -> open a row; afterwards only update its state
                    if (!progress.has(key)) lines.push(reuse({ key, kind: "progress" }));
                    progress.set(key, state);
                    latest = state;
                    break;
                }
                case "Basic":
                    lines.push(reuse({ key: `e:${i}`, kind: "basic", text: e.text }));
                    break;
                case "Error":
                    lines.push(reuse({ key: `e:${i}`, kind: "error", message: e.message }));
                    break;
                case "Download":
                    lines.push(reuse({ key: `e:${i}`, kind: "download", link: e.link }));
                    break;
            }
        });

        return { lines, progress, latest };
    });

    return {
        lines: () => model().lines,
        progress: (key: string) => model().progress.get(key),
        latest: () => model().latest,
    };
}

export type LogModel = ReturnType<typeof createLogModel>;

/* ------------------------------ helpers ------------------------------ */

/** Progress is assumed to be 0-100. Change this one function if your backend sends 0-1. */
export const toPercent = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

/** Accepts seconds (Python's time.time()) or milliseconds. */
export const toMs = (ts: number) => (ts < 1e12 ? ts * 1000 : ts);

export function formatDuration(ms: number) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h) return `${h}h ${m}m ${sec}s`;
    if (m) return `${m}m ${sec}s`;
    return `${sec}s`;
}

export const formatTime = (ts: number | null) =>
    ts == null
        ? "—"
        : new Date(toMs(ts)).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
          });

export const basename = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;