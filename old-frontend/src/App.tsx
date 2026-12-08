import { For, Show, createSignal, type ParentComponent } from 'solid-js';
import "./index.css"
type JobStatus = 'running' | 'cancelling' | 'queued' | 'completed' | 'failed' | 'cancelled';

interface Job {
  id: string;
  name: string;
  status: JobStatus;
  progress: number;
  message: string;
  elapsed: string;
  raw?: Record<string, unknown>;
}

const PRESETS = [
  { id: 'fast', label: 'rate 10k' },
  { id: 'firehose', label: 'rate 1M' },
  { id: 'realistic', label: 'realistic 1.3s' },
] as const;

const STATUS_STYLES: Record<JobStatus, string> = {
  running: 'bg-[#12324f] text-[#7fb6ff]',
  cancelling: 'bg-[#12324f] text-[#7fb6ff]',
  queued: 'bg-[#2b2611] text-warn',
  completed: 'bg-[#10281a] text-[#4ade80]',
  failed: 'bg-[#3a1417] text-[#ff8b86]',
  cancelled: 'bg-[#2a2a2a] text-muted',
};

const MOCK_JOBS: Job[] = [
  {
    id: 'job-01',
    name: 'my-task',
    status: 'running',
    progress: 64,
    message: 'tick 6,400,000 / 10,000,000',
    elapsed: '6.4s',
    raw: { id: 'job-01', status: 'running', rate_hz: 1000000, ticks: 6400000 },
  },
  {
    id: 'job-02',
    name: 'numpy-matrix-bench',
    status: 'queued',
    progress: 0,
    message: 'waiting in queue',
    elapsed: '0.0s',
    raw: { id: 'job-02', status: 'queued', work_ms: 2 },
  },
  {
    id: 'job-03',
    name: 'warmup-pass',
    status: 'completed',
    progress: 100,
    message: 'done',
    elapsed: '1.3s',
    raw: { id: 'job-03', status: 'completed', duration: 1.3 },
  },
];

// --- Grouped Reusable UI Primitives ---

const Panel: ParentComponent<{ title: string; badge?: string | number; class?: string }> = (props) => (
  <section class={`rounded-[10px] border border-line bg-panel p-3.5 ${props.class ?? ''}`}>
    <h2 class="mt-0 mb-3 text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">
      {props.title}{' '}
      <Show when={props.badge !== undefined}>
        <span class="text-text">{props.badge}</span>
      </Show>
    </h2>
    {props.children}
  </section>
);

const FormField = (props: {
  label: string;
  name: string;
  type?: string;
  step?: string;
  value: string | number;
}) => (
  <label class="mb-2.5 block text-xs text-muted">
    {props.label}
    <input
      name={props.name}
      type={props.type ?? 'text'}
      step={props.step}
      value={props.value}
      class="mt-1 w-full rounded-[7px] border border-line bg-input px-2.5 py-2 font-inherit text-text outline-none focus:border-accent"
    />
  </label>
);

const ActionButton: ParentComponent<{
  variant?: 'default' | 'primary';
  size?: 'sm' | 'md';
  type?: 'button' | 'submit';
  disabled?: boolean;
  class?: string;
  onClick?: (e: MouseEvent) => void;
}> = (props) => {
  const isPrimary = () => props.variant === 'primary';
  const isSmall = () => props.size === 'sm';

  return (
    <button
      type={props.type ?? 'button'}
      disabled={props.disabled}
      onClick={props.onClick}
      class={`cursor-pointer rounded-[7px] border font-inherit transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
        isPrimary()
          ? 'w-full border-accent bg-accent p-[9px] text-white hover:brightness-110'
          : 'border-line bg-btn text-text hover:enabled:border-accent'
      } ${isSmall() ? 'px-[9px] py-1 text-xs' : 'px-[11px] py-1.5'} ${props.class ?? ''}`}
    >
      {props.children}
    </button>
  );
};

const JobCard = (props: { job: Job; selected: boolean; onSelect: () => void }) => {
  const isDone = () => props.job.status === 'completed';
  const isActive = () => ['running', 'queued', 'cancelling'].includes(props.job.status);

  return (
    <div
      onClick={props.onSelect}
      class={`mb-2.5 cursor-pointer rounded-[9px] border bg-card px-3 py-[11px] transition-colors ${
        props.selected ? 'border-accent' : 'border-line hover:border-line/80'
      }`}
    >
      <div class="flex items-center justify-between gap-2">
        <span class="truncate font-semibold">{props.job.name}</span>
        <span
          class={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] ${STATUS_STYLES[props.job.status]}`}
        >
          {props.job.status}
        </span>
      </div>

      <div class="mt-[9px] mb-[7px] h-1.5 overflow-hidden rounded-full bg-input">
        <div
          class={`h-full transition-[width] duration-100 ease-linear ${isDone() ? 'bg-ok' : 'bg-accent'}`}
          style={{ width: `${props.job.progress}%` }}
        />
      </div>

      <div class="flex justify-between gap-2.5 text-xs text-muted">
        <span class="truncate">{props.job.message}</span>
        <span class="shrink-0">{props.job.elapsed}</span>
      </div>

      <div class="mt-2.5 flex gap-[7px]" onClick={(e) => e.stopPropagation()}>
        <ActionButton size="sm" disabled={!isActive()}>
          Cancel
        </ActionButton>
        <ActionButton size="sm" disabled={isActive()}>
          Delete
        </ActionButton>
      </div>
    </div>
  );
};

// --- Main Application ---

export default function App() {
  const [connected] = createSignal(true);
  const [jobs] = createSignal<Job[]>(MOCK_JOBS);
  const [selectedId, setSelectedId] = createSignal<string | null>('job-01');

  const selectedJob = () => jobs().find((j) => j.id === selectedId());

  return (
    <div class="min-h-screen">
      {/* Header */}
      <header class="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <span class={`size-[9px] rounded-full ${connected() ? 'bg-ok' : 'bg-bad'}`} />
        <h1 class="m-0 text-[15px] font-semibold">Sync Job Runner</h1>
        <span class="text-xs text-muted">{connected() ? 'connected' : 'connecting…'}</span>
        <span class="ml-auto text-xs text-muted">1 running · 1 queued</span>
      </header>

      {/* Main 3-Column Layout */}
      <main class="grid grid-cols-1 gap-4 p-4 lg:grid-cols-[320px_minmax(0,1fr)_340px]">
        {/* Column 1: Create Form */}
        <Panel title="New job">
          <form onSubmit={(e) => e.preventDefault()}>
            <FormField label="Name" name="name" value="my-task" />
            <FormField label="Duration (s)" name="duration" type="number" step="0.5" value={10} />
            <FormField label="Callback rate (Hz)" name="rate" type="number" step="1" value={1000000} />
            <FormField label="Per-tick work (ms, numpy)" name="work_ms" type="number" step="1" value={0} />

            <ActionButton variant="primary" type="submit">
              Create &amp; queue
            </ActionButton>

            <div class="mt-2 flex gap-1.5">
              <For each={PRESETS}>
                {(preset) => <ActionButton class="flex-1 text-xs">{preset.label}</ActionButton>}
              </For>
            </div>
          </form>

          <p class="mt-3.5 mb-0 text-xs text-muted">
            Jobs run one at a time on a single worker thread, but the API stays responsive. At 1,000,000 Hz the
            legacy loop fires 10M callbacks over ~10s; websocket updates are debounced to ≤10/sec per job.
          </p>
        </Panel>

        {/* Column 2: Job Queue */}
        <Panel title="Jobs" badge={jobs().length}>
          <Show when={jobs().length > 0} fallback={<p class="m-0 text-xs text-muted">No jobs yet.</p>}>
            <For each={jobs()}>
              {(job) => (
                <JobCard
                  job={job}
                  selected={selectedId() === job.id}
                  onSelect={() => setSelectedId(job.id)}
                />
              )}
            </For>
          </Show>
        </Panel>

        {/* Column 3: Live Detail Inspector */}
        <aside class="rounded-[10px] border border-line bg-panel p-3.5">
          <h2 class="mt-0 mb-3 text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">
            Live detail
          </h2>
          <Show
            when={selectedJob()}
            fallback={
              <p class="m-0 text-xs text-muted">
                Click a job card to subscribe to <code>/ws/jobs/&#123;id&#125;</code>.
              </p>
            }
          >
            {(job) => (
              <pre class="m-0 max-h-[60vh] overflow-auto whitespace-pre-wrap break-words text-xs">
                {JSON.stringify(job().raw, null, 2)}
              </pre>
            )}
          </Show>
        </aside>
      </main>
    </div>
  );
}