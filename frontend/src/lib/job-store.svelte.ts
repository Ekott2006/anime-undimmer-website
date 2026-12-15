import type { CallbackMessage, VideoJob, VideoJobPatch } from "#lib/types.ts";

export class JobStore {
  #byId = $state<Record<string, VideoJob>>({});

  /** Reactive array view of all jobs */
  items = $derived<VideoJob[]>(Object.values(this.#byId));

  /** Reactive count of jobs */
  count = $derived<number>(this.items.length);

  /** Get a single job by id, or undefined if missing */
  get(id: string): VideoJob | undefined {
    return this.#byId[id];
  }

  /** Check whether a job with the given id exists */
  has(id: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.#byId, id);
  }

  /** Insert or replace a job by id */
  upsert(job: VideoJob): VideoJob {
    this.#byId[job.id] = job;
    return job;
  }

  /** Partially update an existing job by id; returns updated job or undefined if missing */
  patch(id: string, changes: VideoJobPatch): VideoJob | undefined {
    const existing = this.#byId[id];
    if (!existing) return undefined;

    const nextEvents = changes.events !== undefined ? changes.events : existing.events;

    const updated: VideoJob = {
      ...existing,
      ...changes,
      id: existing.id,
      events: nextEvents,
    };

    this.#byId[id] = updated;
    return updated;
  }

  /** Alias for patch */
  edit(id: string, changes: VideoJobPatch): VideoJob | undefined {
    return this.patch(id, changes);
  }

  /** Append one or more events to an existing job */
  appendEvent(id: string, ...events: CallbackMessage[]): boolean {
    const job = this.#byId[id];
    if (!job || events.length === 0) return false;
    job.events.push(...events);
    return true;
  }

  /** Remove a job by id (alias: delete) */
  remove(id: string): boolean {
    if (!this.has(id)) return false;
    delete this.#byId[id];
    return true;
  }

  /** Delete a job by id */
  delete(id: string): boolean {
    return this.remove(id);
  }

  /** Replace all jobs at once */
  setAll(jobs: VideoJob[]): void {
    const next: Record<string, VideoJob> = {};
    for (const job of jobs) {
      next[job.id] = job;
    }
    this.#byId = next;
  }

  /** Clear all jobs */
  clear(): void {
    this.#byId = {};
  }
}

export function createJobStore(initialJobs: VideoJob[] = []) {
  const store = new JobStore();
  if (initialJobs.length > 0) {
    store.setAll(initialJobs);
  }
  return store;
}
