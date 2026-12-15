<script lang="ts">
  import JobTracker from "#lib/components/job-tracker.svelte";
  import { WSClient } from "#lib/websocket.svelte.ts";
  import type { WebsocketMessage } from "#lib/types.ts";
  import { createJobStore } from "#lib/job-store.svelte.ts";
  import { createCallbacks } from "#lib/data/callbacks.ts";
  import { keysToCamelCase } from "#lib/utils/case-convert.ts";
  import { untrack } from "svelte";
  import { toWebSocketBaseUrl } from "#lib/utils/websocket.ts";
  import { variables } from "../env";
  import { PUBLIC_API_BASE_URL } from "$app/env/public";

  const jobStore = createJobStore();
  const ws = new WSClient<WebsocketMessage>(
    `${toWebSocketBaseUrl(PUBLIC_API_BASE_URL)}/ws/jobs`,
  );

  $effect(() => {
    ws.connect();
    return () => ws.disconnect();
  });

  $effect(() => {
    if (!ws.latestMessage) return;

    const message = keysToCamelCase(ws.latestMessage);

    untrack(() => {
      switch (message.type) {
        case "snapshots":
          jobStore.setAll(message.jobs);
          break;
        case "snapshot":
          break;
        case "events":
          for (const event of message.events) {
            if ("job" in event) {
              if (event.status === "created" || event.status === "edited") {
                jobStore.upsert(event.job);
              } else if (event.status === "deleted") {
                jobStore.delete(event.job.id);
              }
              continue;
            }

            jobStore.edit(event.jobId, {
              status: event.status,
              finishedAt: event.finishedAt,
              startedAt: event.startedAt,
            });

            if (event.event) {
              jobStore.appendEvent(event.jobId, event.event);
            }
          }
          break;
      }
    });
  });

  const callbacks = createCallbacks();
</script>

<JobTracker
  jobs={jobStore.items}
  onCreate={callbacks.onCreate}
  onEdit={callbacks.onEdit}
  onCancel={callbacks.onCancel}
  onDelete={callbacks.onDelete}
/>
