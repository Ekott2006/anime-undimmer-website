<script lang="ts">
  import type { ProcessingStatus, VideoJob } from "#lib/types";
  import { STATUS_VALUES, statusLabel } from "#lib/utils/status";
  import * as Select from "#lib/components/ui/select/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import JobListItem from "./job-list-item.svelte";
  import SearchIcon from "@lucide/svelte/icons/search";
  import XIcon from "@lucide/svelte/icons/x";
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import ClapperboardIcon from "@lucide/svelte/icons/clapperboard";

  let {
    jobs,
    selectedId = null,
    onSelect,
  }: { jobs: VideoJob[]; selectedId?: string | null; onSelect: (id: string) => void } = $props();

  let query = $state("");
  let statusFilter = $state<string>("all");
  let sort = $state<string>("newest");

  const filtered = $derived.by(() => {
    const q = query.trim().toLowerCase();
    const list = jobs.filter((job) => {
      if (statusFilter !== "all" && job.status !== statusFilter) return false;
      if (q) {
        const haystack = `${job.id} ${job.data.inputFile} ${job.data.outputFile}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) =>
      sort === "newest" ? b.createdAt - a.createdAt : a.createdAt - b.createdAt,
    );
  });

  const hasFilters = $derived(query.trim() !== "" || statusFilter !== "all");
  const totalCount = $derived(jobs.length);
  const statusFilterLabel = $derived(
    statusFilter === "all" ? "All statuses" : statusLabel(statusFilter as ProcessingStatus),
  );
  const sortLabel = $derived(sort === "newest" ? "Newest first" : "Oldest first");

  function clearFilters() {
    query = "";
    statusFilter = "all";
  }
</script>

<div class="flex h-full min-h-0 flex-col">
  <div class="flex flex-col gap-2 border-b p-3">
    <div class="relative">
      <SearchIcon
        class="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        bind:value={query}
        placeholder="Search by job id or filename"
        class="pl-8"
        aria-label="Search jobs"
      />
    </div>
    <div class="flex items-center gap-2">
      <Select.Root type="single" bind:value={statusFilter}>
        <Select.Trigger class="h-8 min-w-0 flex-1">
          {statusFilterLabel}
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="all" label="All statuses">All statuses</Select.Item>
          {#each STATUS_VALUES as status (status)}
            <Select.Item value={status} label={statusLabel(status)}>
              {statusLabel(status)}
            </Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
      <Select.Root type="single" bind:value={sort}>
        <Select.Trigger class="h-8 min-w-0 flex-1">
          {sortLabel}
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="newest" label="Newest first">Newest first</Select.Item>
          <Select.Item value="oldest" label="Oldest first">Oldest first</Select.Item>
        </Select.Content>
      </Select.Root>
    </div>
    {#if hasFilters}
      <Button variant="ghost" size="sm" class="self-start text-xs" onclick={clearFilters}>
        <XIcon /> Clear filters
      </Button>
    {/if}
  </div>

  <div class="min-h-0 flex-1 overflow-y-auto">
    {#if totalCount === 0}
      <div class="flex h-full flex-col items-center justify-center gap-2 px-6 py-12 text-center">
        <ClapperboardIcon class="size-8 text-muted-foreground/50" />
        <p class="text-sm font-medium">No jobs yet</p>
        <p class="text-xs text-muted-foreground">
          Create a new processing job to see it appear here.
        </p>
      </div>
    {:else if filtered.length === 0}
      <div class="flex h-full flex-col items-center justify-center gap-2 px-6 py-12 text-center">
        <SlidersHorizontalIcon class="size-8 text-muted-foreground/50" />
        <p class="text-sm font-medium">No jobs match your filters</p>
        <Button variant="outline" size="sm" onclick={clearFilters} class="mt-1">
          <XIcon /> Clear filters
        </Button>
      </div>
    {:else}
      {#each filtered as job (job.id)}
        <JobListItem {job} selected={selectedId === job.id} {onSelect} />
      {/each}
    {/if}
  </div>
</div>
