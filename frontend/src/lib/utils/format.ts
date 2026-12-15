// Pure formatting helpers. No UI, no side-effects — independently testable.

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  timeStyle: "medium",
});

/**
 * Convert a Unix timestamp in seconds to a localized date+time string.
 * Returns an em dash when the timestamp is missing.
 */
export function formatTimestamp(unixSeconds: number | null | undefined): string {
  if (unixSeconds == null) return "—";
  const date = new Date(unixSeconds * 1000);
  if (Number.isNaN(date.getTime())) return "—";
  return dateTimeFormatter.format(date);
}

/** Only the time portion of a Unix-seconds timestamp. */
export function formatTime(unixSeconds: number | null | undefined): string {
  if (unixSeconds == null) return "—";
  const date = new Date(unixSeconds * 1000);
  if (Number.isNaN(date.getTime())) return "—";
  return timeFormatter.format(date);
}

/** Compact relative time such as "2m ago" / "in 3h". Falls back to a date. */
export function formatRelative(
  unixSeconds: number | null | undefined,
  nowSeconds = Date.now() / 1000,
): string {
  if (unixSeconds == null) return "—";
  const diff = unixSeconds - nowSeconds;
  const abs = Math.abs(diff);
  const minute = 60;
  const hour = 60 * minute;
  const day = 24 * hour;

  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (abs < minute) return rtf.format(Math.round(diff), "second");
  if (abs < hour) return rtf.format(Math.round(diff / minute), "minute");
  if (abs < day) return rtf.format(Math.round(diff / hour), "hour");
  if (abs < 30 * day) return rtf.format(Math.round(diff / day), "day");
  return formatTimestamp(unixSeconds);
}

/** Human readable duration in seconds, e.g. "12m 34s" or "1h 05m". */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || seconds < 0 || !Number.isFinite(seconds)) return "—";
  const totalSeconds = Math.round(seconds);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, "0")}s`;
  return `${s}s`;
}

/** Elapsed time between two Unix-seconds timestamps (end - start). */
export function formatElapsed(
  startSeconds: number | null | undefined,
  endSeconds: number | null | undefined,
): string {
  if (startSeconds == null) return "—";
  const end = endSeconds ?? Date.now() / 1000;
  if (end < startSeconds) return "—";
  return formatDuration(end - startSeconds);
}

/**
 * Clamp a percentage into the valid display range [0, 100]. The original value
 * is preserved by the caller (e.g. for the numeric label) while this is used
 * only to size the progress bar.
 */
export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

/** Extract a normalized error message from a thrown value. */
export function normalizeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) {
    const msg = (error as { message: unknown }).message;
    if (typeof msg === "string") return msg;
  }
  return "An unexpected error occurred.";
}

/** Truncate the middle of a string, keeping the start and end visible. */
export function truncateMiddle(value: string, max = 20): string {
  if (value.length <= max) return value;
  const head = Math.ceil((max - 1) / 2);
  const tail = Math.floor((max - 1) / 2);
  return `${value.slice(0, head)}…${value.slice(value.length - tail)}`;
}

/** Pull the bare filename out of a path. */
export function basename(path: string): string {
  if (!path) return "";
  const norm = path.replace(/\\/g, "/");
  const parts = norm.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? norm;
}
