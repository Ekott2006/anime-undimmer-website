import { createSignal } from "solid-js";
import { Job } from "~/websocket/utils";

export type JobEventEntry = Job["events"][number];

export function createJobsStore(initialJobs: Record<string, Job> = {}) {
  const [jobs, setJobs] = createSignal<Record<string, Job>>(initialJobs);


  // Deduplicates concurrent fetches for a missing jobId
  const inflight = new Map<string, Promise<Job | null>>();

  const upsertJob = (job: Job) => {
    setJobs((prev) => ({
      ...prev,
      [job.id]: job,
    }));
  };

 const getJob = (job_id: string): Job | undefined => {
  return jobs()[job_id];
}; 

  const setJobsFromList = (list: Job[], options?: { merge?: boolean }) => {
    setJobs((prev) => {
      const next = options?.merge ? { ...prev } : {};
      for (const job of list) {
        next[job.id] = job;
      }
      return next;
    });
  };

  // Returns true if the job existed and the event was appended;
  // returns false (and fires onMissing if provided) when jobId is not found.
  const appendJobEvent = (
    jobId: string,
    newEvent: JobEventEntry,
    options?: {
      status?: Job["status"];
      started_at?: number | null;
      finished_at?: number | null;
      onMissing?: (jobId: string, event: JobEventEntry) => void;
    },
  ): boolean => {
    let found = false;

    setJobs((prev) => {
      const existing = prev[jobId];
      if (!existing) {
        found = false;
        return prev;
      }

      found = true;
      return {
        ...prev,
        [jobId]: {
          ...existing,
          events: [...existing.events, newEvent],
          ...(options?.status !== undefined ? { status: options.status } : {}),
          ...(options?.started_at !== undefined
            ? { started_at: options.started_at }
            : {}),
          ...(options?.finished_at !== undefined
            ? { finished_at: options.finished_at }
            : {}),
        },
      };
    });

    if (!found) {
      options?.onMissing?.(jobId, newEvent);
    }

    return found;
  };

  // Fetch and upsert a job only if it is not already in the store
  const fetchIfMissing = async (
    jobId: string,
    fetcher: (id: string) => Promise<Job | null | undefined>,
  ): Promise<Job | null> => {
    const cached = jobs()[jobId];
    if (cached) return cached;

    const existingRequest = inflight.get(jobId);
    if (existingRequest) return existingRequest;

    const request = (async (): Promise<Job | null> => {
      try {
        const fetched = await fetcher(jobId);
        if (!fetched) return null;
        upsertJob(fetched);
        return fetched;
      } finally {
        inflight.delete(jobId);
      }
    })();

    inflight.set(jobId, request);
    return request;
  };

  const removeJob = (jobId: string) => {
    setJobs((prev) => {
      if (!(jobId in prev)) return prev;
      const { [jobId]: _, ...rest } = prev;
      return rest;
    });
  };

  const clearJobs = () => {
    setJobs({});
  };

  return {
    jobs,
    setJobs,
    upsertJob,
    setJobsFromList,
    appendJobEvent,
    fetchIfMissing,
    removeJob,
    clearJobs,
    getJob,
  };
}