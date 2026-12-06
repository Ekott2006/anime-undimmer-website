import type { AnimeEvent, Job, VideoProcessingArgs } from "./types";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

export const api = {
  listJobs: (): Promise<Job[]> =>
    fetch("/api/jobs").then(json<Job[]>),

  getJob: (id: string): Promise<Job> =>
    fetch(`/api/jobs/${id}`).then(json<Job>),

  createJob: (args: VideoProcessingArgs): Promise<Job> =>
    fetch("/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(args),
    }).then(json<Job>),

  cancelJob: (id: string): Promise<Job> =>
    fetch(`/api/jobs/${id}/cancel`, { method: "POST" }).then(json<Job>),

  deleteJob: (id: string): Promise<{ deleted: string }> =>
    fetch(`/api/jobs/${id}`, { method: "DELETE" }).then(json<{ deleted: string }>),

  getEvents: (
    id: string,
    since = 0,
    limit = 1000,
  ): Promise<{ events: Array<{ seq: number; event: AnimeEvent }>; next_since: number }> =>
    fetch(`/api/jobs/${id}/events?since=${since}&limit=${limit}`).then(json),
};