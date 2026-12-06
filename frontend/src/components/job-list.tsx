import { For, Show, type Component } from "solid-js";
import type { Job } from "../types";
import { JobCard } from "./job-card";

interface Props {
  jobs: Job[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

export const JobList: Component<Props> = (props) => {
  return (
    <section class="rounded-[10px] border border-line bg-panel p-3.5">
      <h2 class="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
        Jobs <span class="text-fg">({props.jobs.length})</span>
      </h2>
      <Show
        when={props.jobs.length > 0}
        fallback={<p class="text-xs text-muted">No jobs yet.</p>}
      >
        <For each={props.jobs}>
          {(job) => (
            <JobCard
              job={job}
              selected={job.id === props.selectedId}
              onSelect={props.onSelect}
            />
          )}
        </For>
      </Show>
    </section>
  );
};