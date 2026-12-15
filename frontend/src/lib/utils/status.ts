// Pure status helpers shared across components (labels, ordering, grouping).
// Visual styling (badge variant / icon) lives in the StatusBadge component.

import type { ProcessingStatus } from "#lib/types";

export const STATUS_VALUES: ProcessingStatus[] = [
  "queued",
  "running",
  "cancelling",
  "cancelled",
  "completed",
  "failed",
];

const LABELS: Record<ProcessingStatus, string> = {
  queued: "Queued",
  running: "Running",
  cancelling: "Cancelling",
  cancelled: "Cancelled",
  completed: "Completed",
  failed: "Failed",
};

export function statusLabel(status: ProcessingStatus): string {
  return LABELS[status];
}

/** Terminal states no longer accept cancel/edit-of-progress. */
export function isTerminalStatus(status: ProcessingStatus): boolean {
  return status === "completed" || status === "failed" || status === "cancelled";
}

/** Whether the job is currently doing work (and thus cancellable). */
export function isCancellableStatus(status: ProcessingStatus): boolean {
  return status === "queued" || status === "running";
}

/** Whether the job is actively mutating (used for live indicators). */
export function isActiveStatus(status: ProcessingStatus): boolean {
  return status === "running" || status === "cancelling";
}
