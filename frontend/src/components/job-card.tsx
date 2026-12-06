import { Show, type Component } from "solid-js";
import { badgeClass, cn } from "../lib/ui";
import { api } from "../api";
import { Job } from "../types";

interface Props {
  job: Job;
  selected: boolean;
  onSelect: (id: string) => void;
}

const CANCELLABLE = new Set(["queued", "running"]);

const ACTION_BTN =
  "cursor-pointer rounded-lg border border-line bg-panel-4 px-2.5 py-1 text-xs " +
  "text-fg transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-40";

export const JobCard: Component<Props> = (props) => {
  const pct = () => Math.round((props.job.progress ?? 0) * 100);
  const isDone = () => props.job.status === "completed";
  const canCancel = () => CANCELLABLE.has(props.job.status);

  const cancel = async (e: MouseEvent) => {
    e.stopPropagation();
    await api.cancelJob(props.job.id);
  };

  const remove = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Delete job ${props.job.id}?`)) return;
    await api.deleteJob(props.job.id);
  };

  return (
    <div
      class={cn(
        "mb-2.5 cursor-pointer rounded-lg border bg-panel-2 p-3 transition-colors",
        props.selected ? "border-accent" : "border-line",
      )}
      onClick={() => props.onSelect(props.job.id)}
    >
      <div class="flex items-center justify-between gap-2">
        <span class="truncate font-semibold">
          {props.job.id} · {props.job.args.input_file}
        </span>
        <span class={badgeClass(props.job.status)}>{props.job.status}</span>
      </div>

      <div class="my-2 h-1.5 overflow-hidden rounded-full bg-panel-3">
        <div
          class={cn(
            "h-full transition-[width] duration-100",
            isDone() ? "bg-ok" : "bg-accent",
          )}
          style={{ width: `${pct()}%` }}
        />
      </div>

      <div class="flex justify-between gap-2.5 text-xs text-muted">
        <span>
          {props.job.event_count} events · {pct()}%
        </span>
        <span class="truncate">{props.job.message}</span>
      </div>

      <div class="mt-2.5 flex gap-2">
        <Show when={canCancel()}>
          <button class={ACTION_BTN} onClick={cancel}>
            Cancel
          </button>
        </Show>
        <button class={ACTION_BTN} onClick={remove}>
          Delete
        </button>
      </div>
    </div>
  );
};