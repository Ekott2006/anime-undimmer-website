<script lang="ts">
  import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import TrashIcon from "@lucide/svelte/icons/trash";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";

  let {
    open = $bindable(false),
    jobLabel = "",
    pending = false,
    onConfirm,
  }: {
    open?: boolean;
    jobLabel?: string;
    pending?: boolean;
    onConfirm: () => void;
  } = $props();
</script>

<AlertDialog.Root bind:open>
  <AlertDialog.Content>
    <AlertDialog.Header>
      <AlertDialog.Title>Delete this job?</AlertDialog.Title>
      <AlertDialog.Description>
        This permanently removes
        <span class="font-medium text-foreground">{jobLabel}</span>
        and all of its activity. This action cannot be undone.
      </AlertDialog.Description>
    </AlertDialog.Header>
    <AlertDialog.Footer>
      <AlertDialog.Cancel disabled={pending}>Keep job</AlertDialog.Cancel>
      <Button variant="destructive" onclick={onConfirm} disabled={pending}>
        {#if pending}
          <LoaderCircleIcon class="animate-spin" />
        {:else}
          <TrashIcon />
        {/if}
        Delete job
      </Button>
    </AlertDialog.Footer>
  </AlertDialog.Content>
</AlertDialog.Root>
