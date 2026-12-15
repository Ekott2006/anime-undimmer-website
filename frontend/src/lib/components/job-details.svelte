<script lang="ts">
  import type { VideoJob } from "#lib/types";
  import { isCancellableStatus } from "#lib/utils/status";
  import { formatTimestamp, formatElapsed, basename } from "#lib/utils/format";
  import { toast } from "svelte-sonner";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Separator } from "#lib/components/ui/separator/index.js";
  import StatusBadge from "./status-badge.svelte";
  import Thumbnail from "./thumbnail.svelte";
  import ProgressPanel from "./progress-panel.svelte";
  import ActivityTimeline from "./activity-timeline.svelte";
  import CopyIcon from "@lucide/svelte/icons/copy";
  import CheckIcon from "@lucide/svelte/icons/check";
  import PencilIcon from "@lucide/svelte/icons/pencil";
  import BanIcon from "@lucide/svelte/icons/ban";
  import TrashIcon from "@lucide/svelte/icons/trash";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";

  let {
    job,
    onEdit,
    onCancel,
    onRequestDelete,
    cancelPending = false,
  }: {
    job: VideoJob | null;
    onEdit: () => void;
    onCancel: () => void;
    onRequestDelete: () => void;
    cancelPending?: boolean;
  } = $props();

  let copied = $state(false);

  const filename = $derived(
    job ? basename(job.data.inputFile) || job.data.outputFile || job.id : "",
  );
  const canCancel = $derived(job ? isCancellableStatus(job.status) : false);

  async function copyId() {
    if (!job) return;
    try {
      await navigator.clipboard.writeText(job.id);
      copied = true;
      toast.success("Job ID copied to clipboard");
      setTimeout(() => (copied = false), 1500);
    } catch {
      toast.error("Could not copy job ID");
    }
  }

  function field(label: string, value: string | null | undefined) {
    return { label, value: value && value !== "" ? value : "—" };
  }
</script>

{#if !job}
  <div class="flex h-full flex-col items-center justify-center gap-2 px-6 py-12 text-center">
    <p class="text-sm font-medium">No job selected</p>
    <p class="text-xs text-muted-foreground">Choose a job from the list to inspect its details.</p>
  </div>
{:else}
  <div class="flex h-full min-h-0 flex-col">
    <!-- Header -->
    <div class="flex flex-col gap-3 border-b p-4">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 class="truncate text-base font-semibold">{filename}</h2>
          <div class="mt-1 flex items-center gap-1.5">
            <StatusBadge status={job.status} />
          </div>
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
          <Button variant="outline" size="sm" onclick={onEdit}>
            <PencilIcon /> Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            onclick={onCancel}
            disabled={!canCancel || cancelPending}
            title={canCancel ? "Cancel this job" : "Only queued or running jobs can be cancelled"}
          >
            {#if cancelPending}<LoaderCircleIcon class="animate-spin" />{:else}<BanIcon />{/if}
            Cancel
          </Button>
          <Button variant="destructive" size="sm" onclick={onRequestDelete}>
            <TrashIcon /> Delete
          </Button>
        </div>
      </div>

      <div class="flex items-center gap-1.5 text-xs">
        <span class="text-muted-foreground">Job ID</span>
        <code class="rounded bg-muted px-1.5 py-0.5 font-mono">{job.id}</code>
        <Button
          variant="ghost"
          size="icon-xs"
          onclick={copyId}
          aria-label="Copy job ID"
          title="Copy job ID"
        >
          {#if copied}<CheckIcon class="size-3.5 text-emerald-600" />{:else}<CopyIcon />{/if}
        </Button>
      </div>
    </div>

    <!-- Scrollable body -->
    <div class="min-h-0 flex-1 overflow-y-auto">
      <div class="flex flex-col gap-5 p-4">
        <Thumbnail src={job.data.thumbnail} alt={filename} class="w-full" rounded="lg" />

        <section class="flex flex-col gap-2">
          <h3 class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Timeline
          </h3>
          <dl class="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
            <div>
              <dt class="text-xs text-muted-foreground">Created</dt>
              <dd>{formatTimestamp(job.createdAt)}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted-foreground">Started</dt>
              <dd>{formatTimestamp(job.startedAt)}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted-foreground">Finished</dt>
              <dd>{formatTimestamp(job.finishedAt)}</dd>
            </div>
          </dl>
          <p class="text-xs text-muted-foreground">
            Elapsed: <span class="text-foreground/80">
              {formatElapsed(job.startedAt, job.finishedAt)}
            </span>
          </p>
        </section>

        <Separator />

        <section class="flex flex-col gap-2">
          <h3 class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Files</h3>
          <dl class="grid grid-cols-1 gap-y-2 text-sm">
            <div class="flex flex-col gap-0.5">
              <dt class="text-xs text-muted-foreground">Input video</dt>
              <dd class="break-all font-medium">{field("input", job.data.inputFile).value}</dd>
            </div>
            <div class="flex flex-col gap-0.5">
              <dt class="text-xs text-muted-foreground">Output filename</dt>
              <dd class="break-all font-medium">{job.data.outputFile || "—"}</dd>
            </div>
          </dl>
        </section>

        <Separator />

        <section class="flex flex-col gap-2">
          <h3 class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Processing options
          </h3>
          <div class="grid grid-cols-1 gap-y-2 text-sm sm:grid-cols-2">
            <div>
              <dt class="text-xs text-muted-foreground">Plot only</dt>
              <dd class="font-medium">{job.data.onlyPlot ? "Yes" : "No"}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted-foreground">Custom scene</dt>
              <dd class="font-medium">
                {#if job.data.customScene}
                  {job.data.customScene[0]}s – {job.data
                    .customScene[1]}s{#if job.data.customScene[2] != null}
                    · factor {job.data.customScene[2]}{/if}
                {:else}
                  Whole video
                {/if}
              </dd>
            </div>
          </div>
        </section>

        <Separator />

        <section class="flex flex-col gap-2">
          <h3 class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Progress
          </h3>
          <ProgressPanel events={job.events} />
        </section>

        <Separator />

        <section class="flex flex-col gap-2">
          <h3 class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Activity
          </h3>
          <ActivityTimeline events={job.events} />
        </section>
      </div>
    </div>
  </div>
{/if}
