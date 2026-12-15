<script lang="ts">
  import { mode, toggleMode } from "mode-watcher";
  import { Button } from "#lib/components/ui/button/index.js";
  import SunIcon from "@lucide/svelte/icons/sun";
  import MoonIcon from "@lucide/svelte/icons/moon";
</script>

<Button
  variant="ghost"
  size="icon"
  onclick={toggleMode}
  aria-label="Toggle color theme"
  title="Toggle color theme"
>
  {#if mode.current === "dark"}
    <SunIcon class="size-4" />
  {:else}
    <MoonIcon class="size-4" />
  {/if}
</Button>
