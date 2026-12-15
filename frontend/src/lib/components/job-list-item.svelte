<script lang="ts">
  import type { VideoJob } from "#lib/types";
  import { basename, formatRelative, clampPercent } from "#lib/utils/format";
  import { aggregateProgress, maxProgressPercent } from "#lib/utils/progress";
  import StatusBadge from "./status-badge.svelte";
  import Thumbnail from "./thumbnail.svelte";
  import { Progress } from "#lib/components/ui/progress/index.js";
  import { cn } from "#lib/utils";

  let {
    job,
    selected = false,
    onSelect,
  }: { job: VideoJob; selected?: boolean; onSelect: (id: string) => void } = $props();

  const filename = $derived(basename(job.data.outputFile) || job.data.inputFile || job.id);
  const aggregates = $derived(aggregateProgress($state.snapshot(job.events)));
  const peak = $derived(maxProgressPercent(job.events));
  const showProgress = $derived(aggregates.length > 0);
</script>

<button
  type="button"
  onclick={() => onSelect(job.id)}
  class={cn(
    "flex w-full items-start gap-3 border-b border-border/60 px-3 py-2.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    selected && "bg-accent/70 hover:bg-accent/70",
  )}
  aria-current={selected ? "true" : undefined}
>
  <Thumbnail
    src={job.data.thumbnail}
    alt={filename}
    compact
    class="mt-0.5 w-16 shrink-0"
    rounded="sm"
  />
  <div class="min-w-0 flex-1">
    <div class="flex items-center justify-between gap-2">
      <span class="truncate text-sm font-medium">{filename}</span>
      <StatusBadge status={job.status} />
    </div>
    <div class="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
      <span class="truncate font-mono">{job.id}</span>
      <span aria-hidden="true">·</span>
      <span class="whitespace-nowrap">{formatRelative(job.createdAt)}</span>
    </div>
    {#if showProgress}
      <div class="mt-1.5 flex items-center gap-2">
        <Progress value={clampPercent(peak)} max={100} class="h-1.5 flex-1" />
        <span class="tabular-nums text-xs text-muted-foreground">{Math.round(peak)}%</span>
      </div>
    {/if}
  </div>
</button>
