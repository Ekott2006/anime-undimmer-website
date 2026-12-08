import { createMemo, createSignal } from 'solid-js';
import './App.css';
import JobForm from './components/job-form';
import JobList from './components/JobList';
import JobLiveDetail from './components/JobLiveDetail';
import Panel from './components/Panel';
import { Toaster } from './components/ui/toast';
import { createJobsStore } from './hooks/create-job-store';
import createWebSocket from './websocket/create-websocket';
import { Job, parseWebsocketMessage } from './websocket/utils';
import { getJobApiJobsJobIdGet } from './api';
import { httpErrorToast } from './components/error-handling';

export default function App() {
  const jobStore = createJobsStore()
  const [selectedId, setSelectedId] = createSignal<string>();
  const jobData = createMemo(() => Object.values(jobStore.jobs()))
  const ws = createWebSocket(
    () => `ws://localhost:8000/ws/jobs`,
    { onMessage: handleWebsocketMessage }
  );

  async function handleWebsocketMessage(msg: MessageEvent) {
    const value = parseWebsocketMessage(JSON.parse(msg.data));
    console.log(msg.data);
    if (!value) return;

    if (value.type === "snapshots") {
      jobStore.setJobsFromList(value.jobs);
    }

    else if (value.type === "events") {
      value.events.forEach(event => {
        var result = jobStore.appendJobEvent(event.job_id, event);
        if (!result) {
          jobStore.fetchIfMissing(event.job_id, fetchJobById);
        }
      });
    }
  }
  async function fetchJobById(job_id: string) {
    const { data, error } = await getJobApiJobsJobIdGet({ path: { job_id } })

    if (error) {
      httpErrorToast({ error })
      return null;
    }

    // FIXME
    return data as Job
  }

  const connected = createMemo(() => ws.status() == "open")

  return <div class="min-h-screen dark lg:h-dvh lg:flex lg:flex-col lg:overflow-hidden">
    {/* Header */}
    <header class="flex items-center gap-1 border-b border-line px-5 py-3.5">
      <h1 class="m-0 mr-5 text-xl font-semibold">Anime Undimmer </h1>
      <span class={`size-2 rounded-full ${connected() ? 'bg-ok' : 'bg-bad'}`} />
      <span class="text-xs text-muted">{connected() ? 'Connected' : 'Connecting…'}</span>
    </header>

    {/* Main 3-Column Layout */}
    <main class="grid grid-cols-1 gap-4 p-4 lg:flex-1 lg:min-h-0 lg:grid-cols-[320px_minmax(0,1fr)_500px]">
      <Panel title='New Job'>
        <JobForm />
      </Panel>
      <Panel title='Jobs'>
        <JobList jobs={jobData} selectedId={selectedId} setSelectedId={setSelectedId} />
      </Panel>
      <Panel title='Live Detail'>
        <JobLiveDetail  job={jobStore.getJob(selectedId() ?? "")} onOpenChange={setSelectedId} />
      </Panel>
    </main>

    <Toaster />

  </div>
}
