import * as v from "valibot";
import { createStore } from "solid-js";
import { Job, WebsocketMessage, parseWebsocketMessage } from "~/websocket/utils";
import { jobStatusSchema } from "~/websocket/websocket-schema";

const [jobs, setJobs] = createStore<Record<string, Job>>({});
export { jobs };

export function applyMessage(msg: WebsocketMessage) {
    // Solid 2.0 store setters take a draft you mutate directly
    setJobs((draft) => {
        switch (msg.type) {
            case "snapshots":
                for (const job of msg.jobs) draft[job.id] = job;
                break;
            case "snapshot":
                draft[msg.id] = msg.job;
                break;
            case "events":
                for (const ev of msg.events) {
                    const job = draft[ev.job_id];
                    if (!job) continue;
                    if (v.is(jobStatusSchema, ev.status)) job.status = ev.status;
                    if (ev.event) job.events.push(ev.event);
                }
                break;
        }
    });
}

export function connectJobs(url: string) {
    const ws = new WebSocket(url);
    ws.onmessage = (e) => {
        const msg = parseWebsocketMessage(e.data);
        if (msg) applyMessage(msg);
    };
    return () => ws.close();
}