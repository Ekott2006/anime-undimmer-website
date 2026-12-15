// Domain models for the video processing job tracker.
//
// These are the frontend models. The parent application owns API communication
// and is responsible for normalizing any backend (e.g. snake_case) payloads
// into these camelCase shapes at the integration boundary.

export type ProcessingStatus =
  | "queued"
  | "running"
  | "cancelling"
  | "cancelled"
  | "completed"
  | "failed";
export type JobStatus = "created" | "edited" | "cancelled" | "deleted";
export interface VideoProcessingData {
  inputFile: string;
  outputFile: string;
  onlyPlot: boolean;
  customScene: [number, number, number | null] | null;
  thumbnail: string;
  outputDir: string;
}

export interface Job<TData, TEvent> {
  id: string;
  data: TData;
  events: TEvent[];
  status: ProcessingStatus;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
}

export interface ProgressMessage {
  id: string | number;
  value: number;
  description?: string | null;
  type: "Progress";
}

export interface DownloadMessage {
  link: string;
  type: "Download";
}

export interface BasicMessage {
  text: string;
  type: "Basic";
}

export interface ErrorMessage {
  message: string;
  type: "Error";
}

export type CallbackMessage = ProgressMessage | DownloadMessage | BasicMessage | ErrorMessage;

export type VideoJob = Job<VideoProcessingData, CallbackMessage>;

export type VideoJobPatch = Partial<Omit<VideoJob, "id" | "events">> & {
  events?: CallbackMessage[];
};

// Form payload used for both create and edit. The only difference between the
// two modes is the input-video behavior (see schemas/job-form.ts).
export interface JobUpsertForm {
  inputFile: File | null;
  outputFilename: string;
  onlyPlot: boolean;
  customSceneStartSec: number | null;
  customSceneEndSec: number | null;
  customSceneFactor: number | null;
}

// Props the tracker accepts from its parent. The parent owns the jobs array and
// all mutation side-effects (API / WebSocket). Adapted to idiomatic Svelte 5
// component props inside <JobTracker>.
export interface JobTrackerProps {
  jobs: VideoJob[];
  onCreate: (data: JobUpsertForm) => Promise<void>;
  onEdit: (jobId: string, data: JobUpsertForm) => Promise<void>;
  onCancel: (jobId: string) => Promise<void>;
  onDelete: (jobId: string) => Promise<void>;
}

export type JobFormMode = "create" | "edit";

export type WebsocketSnapshotMessage = {
  type: "snapshot";
  id: string;
  job: VideoJob;
};
export type WebsocketSnapshotListMessage = {
  type: "snapshots";
  jobs: VideoJob[];
};
export type WebsocketEventsMessage = {
  type: "events";
  events: EventData[];
};

export type EventData =
  | {
      status: ProcessingStatus;
      jobId: string;
      event?: CallbackMessage;
      finishedAt?: number | null;
      startedAt?: number | null;
    }
  | {
      status: JobStatus;
      job: VideoJob;
    };

export type WebsocketMessage =
  | WebsocketSnapshotMessage
  | WebsocketSnapshotListMessage
  | WebsocketEventsMessage;
