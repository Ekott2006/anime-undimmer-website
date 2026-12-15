<script lang="ts">
  import type { CallbackMessage } from "#lib/types";
  import { projectTimeline } from "#lib/utils/timeline";
  import { clampPercent, truncateMiddle } from "#lib/utils/format";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import DownloadIcon from "@lucide/svelte/icons/download";
  import ExternalLinkIcon from "@lucide/svelte/icons/external-link";
  import InfoIcon from "@lucide/svelte/icons/info";
  import CircleXIcon from "@lucide/svelte/icons/circle-x";

  let { events }: { events: CallbackMessage[] } = $props();

  const entries = $derived(projectTimeline(events));
</script>

{#if entries.length === 0}
  <p class="text-sm text-muted-foreground">No activity recorded yet.</p>
{:else}
  <ol class="flex flex-col">
    {#each entries as entry, i (entry.kind + ":" + i)}
      <li class="relative flex items-start gap-3 py-2">
        <div class="relative flex size-6 shrink-0 items-center justify-center">
          <span
            class="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border {i ===
            entries.length - 1
              ? 'hidden'
              : ''}"
          ></span>
          <span
            class="relative flex size-6 items-center justify-center rounded-full bg-muted text-muted-foreground {entry.kind ===
            'error'
              ? 'bg-destructive/10 text-destructive'
              : ''}"
          >
            {#if entry.kind === "progress"}
              <LoaderCircleIcon class="size-3.5" />
            {:else if entry.kind === "download"}
              <DownloadIcon class="size-3.5" />
            {:else if entry.kind === "basic"}
              <InfoIcon class="size-3.5" />
            {:else}
              <CircleXIcon class="size-3.5" />
            {/if}
          </span>
        </div>

        <div class="min-w-0 flex-1 pt-0.5 text-sm">
          {#if entry.kind === "progress"}
            <div class="flex items-center justify-between gap-2">
              <span class="font-medium capitalize">{String(entry.rawId)}</span>
              <span class="tabular-nums text-muted-foreground">{Math.round(entry.value)}%</span>
            </div>
            {#if entry.description}
              <p class="text-xs text-muted-foreground">{entry.description}</p>
            {/if}
            <div class="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted">
              <div
                class="h-full rounded-full bg-primary transition-all"
                style="width: {clampPercent(entry.value)}%"
              ></div>
            </div>
          {:else if entry.kind === "download"}
            <a
              href={entry.link}
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline"
            >
              <ExternalLinkIcon class="size-3.5" />
              {truncateMiddle(entry.link, 48)}
            </a>
          {:else if entry.kind === "basic"}
            <p class="text-foreground/90">{entry.text}</p>
          {:else}
            <p class="font-medium text-destructive">{entry.message}</p>
          {/if}
        </div>
      </li>
    {/each}
  </ol>
{/if}
