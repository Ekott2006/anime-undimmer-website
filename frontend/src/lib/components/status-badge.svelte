<script lang="ts">
  import { Badge } from "#lib/components/ui/badge/index.js";
  import type { ProcessingStatus } from "#lib/types";
  import { statusLabel } from "#lib/utils/status";
  import ClockIcon from "@lucide/svelte/icons/clock";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import BanIcon from "@lucide/svelte/icons/ban";
  import CircleSlashIcon from "@lucide/svelte/icons/circle-slash";
  import CircleCheckIcon from "@lucide/svelte/icons/circle-check";
  import CircleXIcon from "@lucide/svelte/icons/circle-x";

  let { status, class: className }: { status: ProcessingStatus; class?: string } = $props();

  // Variant + extra color classes per status. Color is never the only signal:
  // every status also carries a distinct icon and a text label.
  const meta = {
    queued: { variant: "secondary", icon: ClockIcon, extra: "" },
    running: { variant: "default", icon: LoaderCircleIcon, extra: "" },
    cancelling: {
      variant: "outline",
      icon: BanIcon,
      extra: "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-400",
    },
    cancelled: { variant: "secondary", icon: CircleSlashIcon, extra: "" },
    completed: {
      variant: "outline",
      icon: CircleCheckIcon,
      extra: "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    },
    failed: { variant: "destructive", icon: CircleXIcon, extra: "" },
  } as const;

  const current = $derived(meta[status]);
  const Icon = $derived(current.icon);
</script>

<Badge variant={current.variant} class={className}>
  <Icon class={status === "running" || status === "cancelling" ? "animate-spin" : ""} />
  {statusLabel(status)}
</Badge>
