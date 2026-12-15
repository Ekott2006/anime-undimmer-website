<script lang="ts">
  import type { CallbackMessage } from "#lib/types";
  import { aggregateProgress } from "#lib/utils/progress";
  import { clampPercent } from "#lib/utils/format";
  import { Progress } from "#lib/components/ui/progress/index.js";

  let { events }: { events: CallbackMessage[] } = $props();

  const aggregates = $derived(aggregateProgress(events));
</script>

{#if aggregates.length === 0}
  <p class="text-sm text-muted-foreground">No progress reported yet.</p>
{:else}
  <ul class="flex flex-col gap-3">
    {#each aggregates as entry (entry.key)}
      <li class="flex flex-col gap-1">
        <div class="flex items-center justify-between text-xs">
          <span class="font-medium capitalize">{String(entry.rawId)}</span>
          <!-- Original value is preserved in the label; only the bar is clamped. -->
          <span class="tabular-nums text-muted-foreground">{Math.round(entry.value)}%</span>
        </div>
        <Progress value={clampPercent(entry.value)} max={100} />
        {#if entry.description}
          <span class="text-xs text-muted-foreground">{entry.description}</span>
        {/if}
      </li>
    {/each}
  </ul>
{/if}
