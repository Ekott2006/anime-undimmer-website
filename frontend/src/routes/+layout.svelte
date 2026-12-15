<script lang="ts">
  import "../app.css";
  import favicon from "#lib/assets/favicon.svg";
  import { ModeWatcher } from "mode-watcher";
  import { Toaster } from "#lib/components/ui/sonner/index.js";
  import type { LayoutProps } from "./$types";
  import { QueryClient, QueryClientProvider } from "@tanstack/svelte-query";

  let { children }: LayoutProps = $props();
  const queryClient = new QueryClient();
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
  <title>Video Processing Job Tracker</title>
</svelte:head>

<ModeWatcher />
<QueryClientProvider client={queryClient}>
  {@render children()}
</QueryClientProvider>

<Toaster position="bottom-right" richColors closeButton expand={false} />
