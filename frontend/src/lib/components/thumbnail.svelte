<script lang="ts">
  import FilmIcon from "@lucide/svelte/icons/film";
  import { cn } from "#lib/utils";

  let {
    src,
    alt = "",
    class: className,
    rounded = "md",
    compact = false,
  }: {
    src: string;
    alt?: string;
    class?: string;
    rounded?: "sm" | "md" | "lg";
    compact?: boolean;
  } = $props();

  let errored = $state(false);
  const hasImage = $derived(Boolean(src) && !errored);

  const roundedClass = $derived(
    rounded === "lg" ? "rounded-lg" : rounded === "sm" ? "rounded-sm" : "rounded-md",
  );

  // Reset the error flag whenever the source changes so a new image gets a fresh
  // chance to load.
  $effect(() => {
    src;
    errored = false;
  });
</script>

<div
  class={cn(
    "relative flex aspect-video items-center justify-center overflow-hidden bg-muted text-muted-foreground",
    roundedClass,
    className,
  )}
>
  {#if hasImage}
    <img {src} {alt} class="size-full object-cover" onerror={() => (errored = true)} />
  {:else}
    <FilmIcon class={cn(compact ? "size-5" : "size-8", "opacity-40")} />
  {/if}
</div>
