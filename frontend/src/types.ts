export type ProcessingStatus =
  | "queued"
  | "running"
  | "cancelling"
  | "cancelled"
  | "completed"
  | "failed";

export const TERMINAL_STATUSES: ReadonlySet<ProcessingStatus> = new Set([
  "completed",
  "cancelled",
  "failed",
]);

export interface VideoProcessingArgs {
  input_file: string;
  thumbnail?: string | null;
  output_file?: string | null;
  output_dir?: string;
  modal?: boolean;
  only_plot?: boolean;
  custom_scene?: string[] | null;
}

export interface CallbackMessage {
  progress: number;
  frame: number;
  total_frames: number;
  message: string;
  stage: string;
}

export interface AnimeEvent {
  status: ProcessingStatus;
  data: CallbackMessage | null;
}

export interface Job {
  id: string;
  args: VideoProcessingArgs;
  status: ProcessingStatus;
  progress: number;
  message: string;
  result: Record<string, unknown> | null;
  error: string | null;
  created_at: number;
  started_at: number | null;
  finished_at: number | null;
  event_count: number;
}

/** Server → client envelopes for `/ws/jobs`. */
export interface GlobalSnapshot {
  type: "snapshot";
  jobs: Job[];
}

export type ServerMessage = GlobalSnapshot;