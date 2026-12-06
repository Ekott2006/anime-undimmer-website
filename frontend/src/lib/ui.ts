import type { ProcessingStatus } from "../types";

export const cn = (
  ...parts: Array<string | false | null | undefined>
): string => parts.filter(Boolean).join(" ");

const BADGE_BASE =
  "whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium";

const BADGE_STATUS: Record<ProcessingStatus, string> = {
  running: "bg-[#12324f] text-[#7fb6ff]",
  cancelling: "bg-[#12324f] text-[#7fb6ff]",
  queued: "bg-[#2b2611] text-warn",
  completed: "bg-[#10281a] text-[#4ade80]",
  failed: "bg-[#3a1417] text-[#ff8b86]",
  cancelled: "bg-[#2a2a2a] text-muted",
};

export const badgeClass = (status: ProcessingStatus): string =>
  `${BADGE_BASE} ${BADGE_STATUS[status] ?? ""}`;

const EVENT_STATUS: Record<ProcessingStatus, string> = {
  running: "text-[#7fb6ff]",
  cancelling: "text-[#7fb6ff]",
  queued: "text-warn",
  completed: "text-[#4ade80]",
  failed: "text-[#ff8b86]",
  cancelled: "text-muted",
};

export const eventStatusClass = (status: ProcessingStatus): string =>
  `font-semibold mr-1.5 ${EVENT_STATUS[status] ?? ""}`;