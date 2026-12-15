<script lang="ts">
  import { toast } from "svelte-sonner";
  import type { JobTrackerProps, JobUpsertForm, VideoJob } from "#lib/types";
  import { basename, normalizeError } from "#lib/utils/format";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Sheet from "#lib/components/ui/sheet/index.js";
  import JobList from "./job-list.svelte";
  import JobDetails from "./job-details.svelte";
  import JobForm from "./job-form.svelte";
  import DeleteConfirmDialog from "./delete-confirm-dialog.svelte";
  import ThemeToggle from "./theme-toggle.svelte";
  import ClapperboardIcon from "@lucide/svelte/icons/clapperboard";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import PanelLeftCloseIcon from "@lucide/svelte/icons/panel-left-close";
  import PanelLeftOpenIcon from "@lucide/svelte/icons/panel-left-open";
  import { createJobEasyApiJobsEasyPost } from "../../api/backend";

  let { jobs, onCreate, onEdit, onCancel, onDelete }: JobTrackerProps = $props();

  // ---- UI state (owned by the tracker, survives new jobs array references) ----
  let selectedJobId = $state<string | null>(null);
  let createCollapsed = $state(false);

  type FormSession = {
    mode: "create" | "edit";
    jobId: string | null;
    key: number;
  };
  let formSession = $state<FormSession>({
    mode: "create",
    jobId: null,
    key: 0,
  });

  let detailsSheetOpen = $state(false);
  let formSheetOpen = $state(false);

  let pending = $state<Record<string, boolean>>({});
  let deleteTarget = $state<{ id: string; label: string } | null>(null);
  let deleteDialogOpen = $state(false);

  // ---- Responsive: lg+ uses the desktop master-detail; below lg uses sheets ----
  let isDesktop = $state(
    typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches,
  );
  $effect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const handler = (e: MediaQueryListEvent) => {
      isDesktop = e.matches;
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  });

  // ---- Derived selections (recompute when jobs reference changes) ----
  // Preserves the selection across new array references; null when the job is
  // gone, which the details panel handles gracefully.
  const selectedJob = $derived(jobs.find((job) => job.id === selectedJobId) ?? null);
  const editingJob = $derived(
    formSession.mode === "edit" ? (jobs.find((job) => job.id === formSession.jobId) ?? null) : null,
  );

  const formPending = $derived(
    formSession.mode === "create" ? !!pending["create"] : !!pending[`edit:${formSession.jobId}`],
  );
  const deletePending = $derived(deleteTarget ? !!pending[`delete:${deleteTarget.id}`] : false);

  function cancelPendingFor(id: string | null): boolean {
    return id ? !!pending[`cancel:${id}`] : false;
  }

  function setPending(key: string, value: boolean) {
    pending[key] = value;
  }

  // ---- Navigation ----
  function selectJob(id: string) {
    selectedJobId = id;
    if (!isDesktop) detailsSheetOpen = true;
  }

  function openCreate() {
    formSession = { mode: "create", jobId: null, key: formSession.key + 1 };
    if (!isDesktop) formSheetOpen = true;
  }

  function openEdit(job: VideoJob) {
    formSession = { mode: "edit", jobId: job.id, key: formSession.key + 1 };
    if (!isDesktop) {
      detailsSheetOpen = false;
      formSheetOpen = true;
    }
  }

  function closeForm() {
    // Return the form panel to create mode after a successful submit.
    formSession = { mode: "create", jobId: null, key: formSession.key + 1 };
    if (!isDesktop) formSheetOpen = false;
  }

  // ---- Mutations (toast + loading state; the parent is authoritative) ----
  async function submitForm(data: JobUpsertForm): Promise<boolean> {
    if (formSession.mode === "create") {
      setPending("create", true);
      try {
        await onCreate(data);
        toast.success("Job created.");
        closeForm();
        return true;
      } catch (error) {
        toast.error(normalizeError(error));
        return false;
      } finally {
        setPending("create", false);
      }
    }

    const id = formSession.jobId;
    if (!id) return false;
    setPending(`edit:${id}`, true);
    try {
      await onEdit(id, data);
      toast.success("Job updated.");
      closeForm();
      return true;
    } catch (error) {
      toast.error(normalizeError(error));
      return false;
    } finally {
      setPending(`edit:${id}`, false);
    }
  }

  async function handleCancel(id: string) {
    if (pending[`cancel:${id}`]) return;
    setPending(`cancel:${id}`, true);
    try {
      await onCancel(id);
      toast.success("Cancellation requested.");
    } catch (error) {
      toast.error(normalizeError(error));
    } finally {
      setPending(`cancel:${id}`, false);
    }
  }

  function requestDelete(job: VideoJob) {
    deleteTarget = {
      id: job.id,
      label: basename(job.data.inputFile) || job.data.outputFile || job.id,
    };
    deleteDialogOpen = true;
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setPending(`delete:${id}`, true);
    try {
      await onDelete(id);
      toast.success("Job deleted.");
      deleteDialogOpen = false;
      deleteTarget = null;
      if (selectedJobId === id) selectedJobId = null;
    } catch (error) {
      toast.error(normalizeError(error));
    } finally {
      setPending(`delete:${id}`, false);
    }
  }

  const jobsCount = $derived(jobs.length);
</script>

<div class="flex h-[100dvh] flex-col bg-background text-foreground">
  <header class="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2.5">
    <div class="flex items-center gap-2.5">
      <span
        class="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground"
      >
        <ClapperboardIcon class="size-4.5" />
      </span>
      <div class="leading-tight">
        <p class="text-sm font-semibold">Video Processing Tracker</p>
        <p class="text-xs text-muted-foreground">
          {jobsCount} job{jobsCount === 1 ? "" : "s"}
        </p>
      </div>
    </div>
    <div class="flex items-center gap-1">
      {#if !isDesktop}
        <Button size="sm" onclick={openCreate}>
          <PlusIcon />
          New job
        </Button>
      {/if}
      <ThemeToggle />
    </div>
  </header>

  <div class="min-h-0 flex-1">
    {#if isDesktop}
      <!-- Desktop: master-detail with a collapsible create/edit panel -->
      <div class="flex h-full min-h-0">
        {#if createCollapsed}
          <aside class="flex w-12 shrink-0 flex-col items-center gap-2 border-r py-3">
            <Button
              variant="ghost"
              size="icon"
              onclick={() => (createCollapsed = false)}
              title="Expand create panel"
              aria-label="Expand create panel"
            >
              <PanelLeftOpenIcon class="size-4" />
            </Button>
          </aside>
        {:else}
          <aside class="flex w-[340px] shrink-0 flex-col border-r">
            <div class="flex shrink-0 items-center justify-between border-b px-3 py-2">
              <span class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {formSession.mode === "edit" ? "Edit job" : "Create job"}
              </span>
              <div class="flex items-center gap-0.5">
                {#if formSession.mode === "edit"}
                  <Button variant="ghost" size="sm" onclick={openCreate}>
                    <PlusIcon />
                    New
                  </Button>
                {/if}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onclick={() => (createCollapsed = true)}
                  title="Collapse create panel"
                  aria-label="Collapse create panel"
                >
                  <PanelLeftCloseIcon class="size-4" />
                </Button>
              </div>
            </div>
            <div class="min-h-0 flex-1 overflow-y-auto p-3">
              {#key formSession.key}
                <JobForm
                  mode={formSession.mode}
                  job={editingJob}
                  pending={formPending}
                  onSubmit={submitForm}
                />
              {/key}
            </div>
          </aside>
        {/if}

        <section class="flex w-[300px] shrink-0 flex-col border-r">
          <JobList {jobs} selectedId={selectedJobId} onSelect={selectJob} />
        </section>

        <section class="min-w-0 flex-1">
          <JobDetails
            job={selectedJob}
            onEdit={() => selectedJob && openEdit(selectedJob)}
            onCancel={() => selectedJob && handleCancel(selectedJob.id)}
            onRequestDelete={() => selectedJob && requestDelete(selectedJob)}
            cancelPending={cancelPendingFor(selectedJobId)}
          />
        </section>
      </div>
    {:else}
      <!-- Mobile: list as the main view, details + form in sheets -->
      <div class="h-full">
        <JobList {jobs} selectedId={selectedJobId} onSelect={selectJob} />
      </div>

      <Sheet.Root bind:open={detailsSheetOpen}>
        <Sheet.Content side="bottom" class="h-[92dvh] max-h-[92dvh] gap-0 rounded-t-xl">
          <Sheet.Header class="shrink-0 border-b px-4 py-3">
            <Sheet.Title>Job details</Sheet.Title>
            <Sheet.Description class="sr-only">
              Inspect the selected job and run actions.
            </Sheet.Description>
          </Sheet.Header>
          <div class="min-h-0 flex-1 overflow-y-auto">
            <JobDetails
              job={selectedJob}
              onEdit={() => selectedJob && openEdit(selectedJob)}
              onCancel={() => selectedJob && handleCancel(selectedJob.id)}
              onRequestDelete={() => selectedJob && requestDelete(selectedJob)}
              cancelPending={cancelPendingFor(selectedJobId)}
            />
          </div>
        </Sheet.Content>
      </Sheet.Root>

      <Sheet.Root bind:open={formSheetOpen}>
        <Sheet.Content side="bottom" class="h-[92dvh] max-h-[92dvh] gap-0 rounded-t-xl">
          <Sheet.Header class="shrink-0 border-b px-4 py-3">
            <Sheet.Title>
              {formSession.mode === "edit" ? "Edit job" : "New processing job"}
            </Sheet.Title>
            <Sheet.Description class="sr-only">
              Configure and submit a video processing job.
            </Sheet.Description>
          </Sheet.Header>
          <div class="min-h-0 flex-1 overflow-y-auto p-3">
            {#key formSession.key}
              <JobForm
                mode={formSession.mode}
                job={editingJob}
                pending={formPending}
                onSubmit={submitForm}
              />
            {/key}
          </div>
        </Sheet.Content>
      </Sheet.Root>
    {/if}
  </div>
</div>

<DeleteConfirmDialog
  bind:open={deleteDialogOpen}
  jobLabel={deleteTarget?.label ?? ""}
  pending={deletePending}
  onConfirm={confirmDelete}
/>
