<script lang="ts">
  import { defaults, intProxy, numberProxy, superForm } from "sveltekit-superforms";
  import { zod4 } from "sveltekit-superforms/adapters";
  import { untrack } from "svelte";
  import { Button } from "#lib/components/ui/button/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { Checkbox } from "#lib/components/ui/checkbox/index.js";
  import * as Card from "#lib/components/ui/card/index.js";
  import { Separator } from "#lib/components/ui/separator/index.js";
  import { jobUpsertSchema } from "#lib/schemas/job-form";
  import type { JobFormMode, JobUpsertForm, VideoJob } from "#lib/types";
  import { basename } from "#lib/utils/format";
  import FilmIcon from "@lucide/svelte/icons/film";
  import ImageIcon from "@lucide/svelte/icons/image";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import PencilIcon from "@lucide/svelte/icons/pencil";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import RotateCcwIcon from "@lucide/svelte/icons/rotate-ccw";

  let {
    mode,
    job = null,
    pending = false,
    onSubmit,
    onReset,
  }: {
    mode: JobFormMode;
    job?: VideoJob | null;
    pending?: boolean;
    onSubmit: (data: JobUpsertForm) => Promise<boolean>;
    onReset?: () => void;
  } = $props();

  const emptyForm: JobUpsertForm = {
    inputFile: null,
    outputFilename: "",
    onlyPlot: false,
    customSceneStartSec: null,
    customSceneEndSec: null,
    customSceneFactor: null,
  };

  const prefill: Partial<JobUpsertForm> = untrack(() =>
    mode === "edit" && job
      ? {
          inputFile: null,
          outputFilename: job.data.outputFile,
          onlyPlot: job.data.onlyPlot,
          customSceneStartSec: job.data.customScene?.[0] ?? null,
          customSceneEndSec: job.data.customScene?.[1] ?? null,
          customSceneFactor: job.data.customScene?.[2] ?? null,
        }
      : {},
  );

  const adapter = untrack(() => zod4(jobUpsertSchema(mode)));
  const initial = untrack(() =>
    mode === "edit" ? defaults(prefill, adapter) : defaults(emptyForm, adapter),
  );

  const f = superForm(initial, {
    // Fully client-side: no server round-trip. onUpdate is the submit handler.
    SPA: true,
    validators: adapter,
    id: `job-upsert-${crypto.randomUUID()}`,
    onUpdate({ form }) {
      if (!form.valid) return;
      void onSubmit(form.data as JobUpsertForm);
    },
  });

  const { form, errors, enhance, reset } = f;

  // Numeric proxies convert the text input <-> number|null cleanly.
  const startSec = intProxy(f, "customSceneStartSec");
  const endSec = intProxy(f, "customSceneEndSec");
  const factor = numberProxy(f, "customSceneFactor");

  const existingVideoName = $derived(job ? basename(job.data.inputFile) : "");

  function pickInputFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    $form.inputFile = input.files?.[0] ?? null;
  }

  /** Flatten a superforms field error (string | string[]) into text. */
  function errorText(err: unknown): string {
    if (typeof err === "string") return err;
    if (Array.isArray(err)) return err.filter(Boolean).join(" ");
    return "";
  }
</script>

<Card.Root>
  <Card.Header>
    <Card.Title class="flex items-center gap-2">
      {#if mode === "create"}
        <PlusIcon class="size-4" /> New processing job
      {:else}
        <PencilIcon class="size-4" /> Edit job
      {/if}
    </Card.Title>
    <Card.Description>
      {#if mode === "create"}
        Submit a video for processing. Only <code class="text-xs">.mkv</code> input is accepted.
      {:else}
        Update configuration for <span class="font-mono text-xs">{job?.id}</span>. Leave the input
        video empty to keep the existing file.
      {/if}
    </Card.Description>
  </Card.Header>

  <Card.Content>
    <form method="POST" use:enhance class="flex flex-col gap-5" novalidate>
      <!-- Input video -->
      <div class="flex flex-col gap-2">
        <Label for="inputFile">Input video</Label>
        {#if mode === "edit" && existingVideoName}
          <div
            class="flex items-center gap-2 rounded-md border border-dashed bg-muted/40 px-3 py-2 text-sm"
          >
            <FilmIcon class="size-4 text-muted-foreground" />
            <span class="font-medium">{existingVideoName}</span>
            <span class="text-muted-foreground">already attached</span>
          </div>
          <p class="text-xs text-muted-foreground">
            Select a replacement only if you want to swap the video. A replacement must be a
            <code class="text-xs">.mkv</code> file.
          </p>
        {/if}
        <Input
          id="inputFile"
          type="file"
          accept=".mkv"
          onchange={pickInputFile}
          aria-invalid={errorText($errors.inputFile) ? "true" : undefined}
        />
        {#if $form.inputFile}
          <p class="text-xs text-muted-foreground">
            Selected: <span class="font-medium text-foreground">{$form.inputFile.name}</span>
          </p>
        {/if}
        {#if errorText($errors.inputFile)}
          <p class="text-xs text-destructive">{errorText($errors.inputFile)}</p>
        {/if}
      </div>

      <Separator />

      <!-- Output filename -->
      <div class="flex flex-col gap-2">
        <Label for="outputFilename">Output filename</Label>
        <Input
          id="outputFilename"
          bind:value={$form.outputFilename}
          placeholder="e.g. Lecture 03 plot"
          minlength={3}
          maxlength={255}
          autocomplete="off"
          aria-invalid={errorText($errors.outputFilename) ? "true" : undefined}
        />
        {#if errorText($errors.outputFilename)}
          <p class="text-xs text-destructive">{errorText($errors.outputFilename)}</p>
        {/if}
      </div>

      <Separator />

      <!-- Processing options -->
      <div class="flex flex-col gap-3">
        <div class="flex items-start gap-3">
          <Checkbox id="onlyPlot" bind:checked={$form.onlyPlot} />
          <div class="grid gap-1">
            <Label for="onlyPlot" class="peer-disabled:cursor-not-allowed">Plot only</Label>
            <p class="text-xs text-muted-foreground">
              Generate only the plot overlay, skipping the full re-encode.
            </p>
          </div>
        </div>
      </div>

      <div class="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3">
        <div class="flex items-center gap-2 text-sm font-medium">
          <ImageIcon class="size-4 text-muted-foreground" />
          Custom scene window
          <span class="text-xs font-normal text-muted-foreground">(optional)</span>
        </div>
        <p class="text-xs text-muted-foreground">
          Leave empty to process the whole video. When an end time is set, it must be greater than
          the start time.
        </p>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div class="flex flex-col gap-1.5">
            <Label for="customSceneStartSec" class="text-xs">Start (sec)</Label>
            <Input
              id="customSceneStartSec"
              type="number"
              bind:value={$startSec}
              min={0}
              max={86400}
              step={1}
              inputmode="numeric"
              placeholder="0"
            />
          </div>
          <div class="flex flex-col gap-1.5">
            <Label for="customSceneEndSec" class="text-xs">End (sec)</Label>
            <Input
              id="customSceneEndSec"
              type="number"
              bind:value={$endSec}
              min={0}
              max={86400}
              step={1}
              inputmode="numeric"
              placeholder="3600"
              aria-invalid={errorText($errors.customSceneEndSec) ? "true" : undefined}
            />
            {#if errorText($errors.customSceneEndSec)}
              <p class="text-xs text-destructive">{errorText($errors.customSceneEndSec)}</p>
            {/if}
          </div>
          <div class="flex flex-col gap-1.5">
            <Label for="customSceneFactor" class="text-xs">Factor</Label>
            <Input
              id="customSceneFactor"
              type="number"
              bind:value={$factor}
              min={0}
              step="any"
              inputmode="decimal"
              placeholder="> 0"
              aria-invalid={errorText($errors.customSceneFactor) ? "true" : undefined}
            />
            {#if errorText($errors.customSceneFactor)}
              <p class="text-xs text-destructive">{errorText($errors.customSceneFactor)}</p>
            {/if}
          </div>
        </div>
      </div>

      <div class="flex items-center justify-end gap-2 pt-1">
        {#if mode === "create"}
          <Button
            type="button"
            variant="ghost"
            onclick={() => {
              reset();
              onReset?.();
            }}
            disabled={pending}
          >
            <RotateCcwIcon /> Reset
          </Button>
        {/if}
        <Button type="submit" disabled={pending}>
          {#if pending}<LoaderCircleIcon class="animate-spin" />{/if}
          {mode === "create" ? "Create job" : "Save changes"}
        </Button>
      </div>
    </form>
  </Card.Content>
</Card.Root>
