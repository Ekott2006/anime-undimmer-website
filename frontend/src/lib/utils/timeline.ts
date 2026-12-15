// Activity timeline projection.
//
// The timeline is a simplified view of current activity, not a debug log:
//   - For every unique progress id, show ONLY its latest progress event.
//   - For every other event type (Basic, Download, Error), show every event.
//   - Newest activity first.
//
// This is a pure, non-mutating projection over the raw events array. It is
// O(n) and stays responsive with thousands of raw events because each event is
// visited at most once and progress deduplication uses a Set.
//
// It is implemented separately from the UI so it can be unit-tested in
// isolation.

import type { CallbackMessage } from "#lib/types";
import { progressKey } from "./progress";

export type TimelineEntry =
  | {
      kind: "progress";
      key: string;
      rawId: string | number;
      value: number;
      description: string | null;
    }
  | { kind: "download"; link: string }
  | { kind: "basic"; text: string }
  | { kind: "error"; message: string };

/**
 * Project a raw event stream into a newest-first activity timeline.
 *
 * Iterating from the end of the array means the first time we encounter a
 * given progress id is also its latest occurrence, so deduplication and
 * "latest wins" happen in a single pass. Non-progress events are emitted in
 * the same newest-first order.
 */
export function projectTimeline(events: readonly CallbackMessage[]): TimelineEntry[] {
  const result: TimelineEntry[] = [];
  const seenProgress = new Set<string>();

  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];

    switch (event.type) {
      case "Progress": {
        const key = progressKey(event.id);
        if (seenProgress.has(key)) break;
        seenProgress.add(key);
        result.push({
          kind: "progress",
          key,
          rawId: event.id,
          value: event.value,
          description: event.description ?? null,
        });
        break;
      }
      case "Download":
        result.push({ kind: "download", link: event.link });
        break;
      case "Basic":
        result.push({ kind: "basic", text: event.text });
        break;
      case "Error":
        result.push({ kind: "error", message: event.message });
        break;
    }
  }

  return result;
}
