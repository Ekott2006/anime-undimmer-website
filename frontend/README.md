# Video Processing Job Tracker

A fully client-side video processing job tracker built with **Svelte 5 (runes)**,
**SvelteKit** (SPA, SSR off), **TypeScript** (strict), **Tailwind CSS v4** and
**shadcn-svelte**. It is designed to be embedded by a parent application that
owns the API, the OpenAPI-generated client and the WebSocket integration.

The tracker itself contains **no HTTP, WebSocket, polling or fetching logic**. It
receives a `jobs` array and four mutation callbacks as props and reacts to new
data.

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173
```

Other scripts:

```bash
npm run build    # static SPA build into ./build (adapter-static, fallback index.html)
npm run preview  # serve the production build
npm run check    # svelte-check (0 errors / 0 warnings)
```

## Tech stack

- Svelte 5 with runes (`$state`, `$derived`, `$props`, `$effect`).
- SvelteKit 3 as the project foundation, configured for **client-side rendering
  only** (`ssr = false`, `prerender = false`, `adapter-static` with a fallback
  page).
- TypeScript strict mode, no `any`.
- Tailwind CSS v4 (`@tailwindcss/vite`, CSS-based theme tokens).
- shadcn-svelte (components in `src/lib/components/ui`, zinc base color).
- Zod v4 for runtime validation and the form schema.
- Superforms v3 in **client-side SPA mode** (`superForm(defaults(...), { SPA: true })`).
- svelte-sonner for toast notifications.
- `@lucide/svelte` icons.

## Project structure

```
src/
├─ app.css                          # Tailwind v4 + shadcn zinc theme tokens
├─ app.html
├─ lib/
│  ├─ types.ts                      # Domain models (ProcessingStatus, Job, VideoJob, CallbackMessage, JobUpsertForm, JobTrackerProps)
│  ├─ utils.ts                      # cn() + shared shadcn type helpers
│  ├─ schemas/
│  │  └─ job-form.ts                # Zod schema (create/edit) with cross-field scene validation
│  ├─ utils/
│  │  ├─ format.ts                  # timestamp / duration / clamp / error normalization (pure)
│  │  ├─ progress.ts                # aggregateProgress() — one entry per progress id (pure)
│  │  ├─ timeline.ts                # projectTimeline() — newest-first, dedupes progress (pure)
│  │  └─ status.ts                  # status labels / grouping helpers (pure)
│  ├─ mock/
│  │  ├─ data.ts                    # realistic mock VideoJob[] incl. a 3000+ event stress job
│  │  ├─ callbacks.ts               # mock onCreate/onEdit/onCancel/onDelete + live updater
│  │  └─ thumbnails.ts              # inline SVG data-URL mock thumbnails
│  └─ components/
│     ├─ ui/                        # shadcn-svelte primitives (added via the CLI)
│     ├─ job-tracker.svelte         # top-level orchestrator: responsive layout + integration boundary
│     ├─ job-list.svelte            # search / status filter / sort / clear / empty states
│     ├─ job-list-item.svelte       # thumbnail, filename, id, status, progress summary
│     ├─ job-details.svelte         # timestamps, files, options, actions, copy id
│     ├─ job-form.svelte            # reusable create/edit form (Superforms + Zod)
│     ├─ progress-panel.svelte      # one bar per progress id, clamped visual + original value
│     ├─ activity-timeline.svelte   # projected activity (newest first)
│     ├─ status-badge.svelte        # status -> badge variant + icon + label (not color-only)
│     ├─ thumbnail.svelte           # image with video placeholder fallback
│     ├─ delete-confirm-dialog.svelte
│     └─ theme-toggle.svelte
└─ routes/
   ├─ +layout.svelte                # imports app.css, mounts ModeWatcher + Toaster
   ├─ +layout.ts                    # ssr = false; prerender = false
   └─ +page.svelte                  # DEMO: owns the mock store + callbacks + live updater
```

## The integration boundary

The tracker is a single component, `JobTracker`, whose props are exactly the
contract the parent must satisfy:

```ts
interface JobTrackerProps {
  jobs: VideoJob[];
  onCreate: (data: JobUpsertForm) => Promise<void>;
  onEdit: (jobId: string, data: JobUpsertForm) => Promise<void>;
  onCancel: (jobId: string) => Promise<void>;
  onDelete: (jobId: string) => Promise<void>;
}
```

The parent owns the `jobs` array and pushes **new array references** whenever
data changes (from the OpenAPI client or WebSocket). The tracker:

- does **not** keep a second authoritative copy of the jobs;
- preserves the selected job id across new array references and recomputes the
  selected job, progress aggregation and timeline projection reactively;
- handles removal of the selected job gracefully (details panel shows an empty
  state);
- preserves list filters and scroll position (the list stays mounted while
  details/form overlay it on mobile);
- treats the callbacks as authoritative and **never** optimistically mutates
  jobs — it awaits each callback, shows a success/error toast, and only clears
  its local UI state on success.

To connect a real backend, replace `src/routes/+page.svelte` (the demo) with
your own parent that supplies `jobs` and the four callbacks. Mock data and mock
operations live entirely in `src/lib/mock/` and are not imported by any
reusable component.

## Forms (create / edit)

A single `JobForm` is used for both modes. The only difference is the input
video:

- **Create**: an input video is required and must be `.mkv`.
- **Edit**: the existing video is shown as "already attached"; the input file may
  stay `null` (meaning _retain the existing video_) or be replaced with another
  `.mkv`.

Validation (Zod, attached to the right fields, shown only after interaction or
submit):

- `outputFilename`: 3–255 chars, required.
- `onlyPlot`: boolean.
- `customSceneStartSec` / `customSceneEndSec`: optional integers, 0–86400.
- `customSceneFactor`: optional number, strictly > 0.
- Cross-field: when an end time is set, a missing start is treated as 0 and the
  end must be strictly greater than the start; the error is attached to the
  end-time field.

Thumbnail selection shows an immediate preview (object URL, revoked on
change/unmount); in edit mode the existing thumbnail is shown until a new one is
selected.

## Progress aggregation & activity timeline

Both are pure, non-mutating, O(n) utilities in `src/lib/utils/`:

- `aggregateProgress(events)` collapses the raw stream to **one entry per unique
  progress id**, preserving numeric vs string ids (`1` and `"1"` are distinct),
  keeping the latest value and the latest non-empty description.
- `projectTimeline(events)` returns a newest-first timeline: the latest event
  per progress id plus every Basic / Download / Error message. The raw events
  array is never mutated.

The progress panel clamps the bar to `[0, 100]` for display while preserving the
original value in the label. The demo includes a job with **3000+ raw progress
events** that collapses to two progress bars and a handful of timeline entries.

## Mock demo

`src/routes/+page.svelte` wires a `$state` jobs array, the mock callbacks and a
small live updater that advances running jobs' progress (simulating WebSocket
pushes) so reactive progress aggregation and timeline projection can be watched
live. Resetting the page regenerates the mock dataset.

Tip for testing the **error toast** path: create or edit a job whose output
filename starts with `error` (case-insensitive) — the mock service rejects it.

## Notes

- SvelteKit 3 removed the `#lib` alias in favor of `#lib`. shadcn-svelte (and
  this codebase) standardize on `#lib`, so it is re-bound via `alias: { #lib:
  'src/lib' }` in `vite.config.ts`. SvelteKit emits a deprecation warning for
  this alias; it is the documented escape hatch and is harmless.
- All timestamps are Unix seconds and converted at display time.
- camelCase is used throughout; any future snake_case → camelCase normalization
  belongs at the integration boundary, not in the models.
