import { createSignal, type Component } from "solid-js";
import { VideoProcessingArgs } from "../types";
import { api } from "../api";


const DEFAULTS: VideoProcessingArgs = {
  input_file: "demo.mp4",
  thumbnail: null,
  output_file: "out.mp4",
  output_dir: "./out",
  modal: false,
  only_plot: false,
  custom_scene: null,
};

const LABEL = "block mb-2.5 text-xs text-muted";
const INPUT =
  "mt-1 w-full rounded-lg border border-line bg-panel-3 px-2.5 py-2 text-fg";
const BTN =
  "cursor-pointer rounded-lg border border-line bg-panel-4 px-3 py-1.5 text-fg " +
  "transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-40";

export const JobForm: Component = () => {
  const [form, setForm] = createSignal<VideoProcessingArgs>({ ...DEFAULTS });
  const [submitting, setSubmitting] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.createJob(form());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const set = <K extends keyof VideoProcessingArgs>(
    key: K,
    value: VideoProcessingArgs[K],
  ) => setForm((prev) => ({ ...prev, [key]: value }));

  return (
    <section class="rounded-[10px] border border-line bg-panel p-3.5">
      <h2 class="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
        New job
      </h2>
      <form onSubmit={submit}>
        <label class={LABEL}>
          Input file
          <input
            class={INPUT}
            value={form().input_file}
            onInput={(e) => set("input_file", e.currentTarget.value)}
            required
          />
        </label>

        <label class={LABEL}>
          Thumbnail (optional)
          <input
            class={INPUT}
            value={form().thumbnail ?? ""}
            onInput={(e) => set("thumbnail", e.currentTarget.value || null)}
          />
        </label>

        <label class={LABEL}>
          Output file
          <input
            class={INPUT}
            value={form().output_file ?? ""}
            onInput={(e) => set("output_file", e.currentTarget.value || null)}
          />
        </label>

        <label class={LABEL}>
          Output dir
          <input
            class={INPUT}
            value={form().output_dir ?? ""}
            onInput={(e) => set("output_dir", e.currentTarget.value)}
          />
        </label>

        <label class={LABEL}>
          Custom scenes (comma-separated)
          <input
            class={INPUT}
            value={(form().custom_scene ?? []).join(",")}
            onInput={(e) => {
              const v = e.currentTarget.value.trim();
              set("custom_scene", v ? v.split(",").map((s) => s.trim()) : null);
            }}
          />
        </label>

        <div class="mb-3 flex gap-4">
          <label class="inline-flex items-center gap-1.5 text-xs text-fg">
            <input
              type="checkbox"
              class="accent-accent"
              checked={!!form().modal}
              onChange={(e) => set("modal", e.currentTarget.checked)}
            />
            modal
          </label>
          <label class="inline-flex items-center gap-1.5 text-xs text-fg">
            <input
              type="checkbox"
              class="accent-accent"
              checked={!!form().only_plot}
              onChange={(e) => set("only_plot", e.currentTarget.checked)}
            />
            only_plot
          </label>
        </div>

        <button
          type="submit"
          disabled={submitting()}
          class="w-full rounded-lg border border-accent bg-accent px-3 py-2.5 text-white transition-colors hover:bg-accent/90 disabled:opacity-40"
        >
          {submitting() ? "Queueing…" : "Create & queue"}
        </button>

        {error() && <p class="mt-2 text-xs text-bad">{error()}</p>}
      </form>
    </section>
  );
};