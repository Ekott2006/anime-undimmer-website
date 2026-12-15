// Progress aggregation utility.
//
// Progress messages carry an `id` identifying a unique progress operation
// within a job (e.g. "download", "scenes", or a numeric operation id). Multiple
// events share the same id as the operation advances. This module collapses
// the raw event stream into one entry per unique id, keeping the latest value
// and description.
//
// The implementation is pure and non-mutating: it never modifies the input
// events array. It is O(n) and safe to run on jobs with thousands of events.

import type { CallbackMessage } from "#lib/types";

export interface ProgressAggregate {
  /** Stable key used for de-duplication, encoding the id type. */
  key: string;
  /** The original id, preserving numeric vs string identity. */
  rawId: string | number;
  /** The latest reported value (un-clamped; the UI clamps for display). */
  value: number;
  /** The latest non-empty description, if any. */
  description: string | null;
}

/**
 * Build a stable key that distinguishes numeric ids from string ids, so a
 * numeric `1` and a string `"1"` produce two separate progress bars.
 */
export function progressKey(id: string | number): string {
  return typeof id === "number" ? `n:${id}` : `s:${id}`;
}

/**
 * Collapse a stream of callback messages into one progress entry per unique
 * progress id, preserving first-seen order and the latest value/description.
 */
export function aggregateProgress(events: readonly CallbackMessage[]): ProgressAggregate[] {
  const map = new Map<string, ProgressAggregate>();

  for (const event of events) {
    if (!event || event.type !== "Progress") continue;
    const key = progressKey(event.id);
    const existing = map.get(key);

    if (!existing) {
      map.set(key, {
        key,
        rawId: event.id,
        value: event.value,
        description: event.description ?? null,
      });
      continue;
    }

    // Latest value always wins.
    existing.value = event.value;
    // Keep the latest non-empty description; a later event with no
    // description does not wipe a previously reported one.
    if (event.description) {
      existing.description = event.description;
    }
  }

  return Array.from(map.values());
}

/**
 * Convenience: the highest progress value across all ids, clamped to [0, 100].
 * Useful for a compact "current progress" summary in list items.
 */
export function maxProgressPercent(events: readonly CallbackMessage[]): number {
  const aggregates = aggregateProgress(events);
  if (aggregates.length === 0) return 0;
  const peak = aggregates.reduce((max, entry) => Math.max(max, entry.value), 0);
  return Math.min(100, Math.max(0, peak));
}
