import * as v from "valibot";
import {
    basicMessageSchema,
    broadcasterEventDataSchema,
    callbackMessageSchema,
    downloadMessageSchema,
    errorMessageSchema,
    jobSchema,
    processingStatusSchema,
    progressMessageSchema,
    videoProcessingDataSchema,
    websocketEventsMessageSchema,
    websocketMessageSchema,
    websocketSnapshotListMessageSchema,
    websocketSnapshotMessageSchema,
} from "./websocket-schema";

export type ProgressMessage = v.InferOutput<typeof progressMessageSchema>;
export type DownloadMessage = v.InferOutput<typeof downloadMessageSchema>;
export type BasicMessage = v.InferOutput<typeof basicMessageSchema>;
export type ErrorMessage = v.InferOutput<typeof errorMessageSchema>;
export type CallbackMessage = v.InferOutput<typeof callbackMessageSchema>;

export type ProcessingStatus = v.InferOutput<typeof processingStatusSchema>;
export type VideoProcessingData = v.InferOutput<typeof videoProcessingDataSchema>;
export type Job = v.InferOutput<typeof jobSchema>;
export type BroadcasterEventData = v.InferOutput<typeof broadcasterEventDataSchema>;

export type WebsocketSnapshotMessage = v.InferOutput<typeof websocketSnapshotMessageSchema>;
export type WebsocketSnapshotListMessage = v.InferOutput<typeof websocketSnapshotListMessageSchema>;
export type WebsocketEventsMessage = v.InferOutput<typeof websocketEventsMessageSchema>;

export type WebsocketMessage =
    | WebsocketSnapshotListMessage
    | WebsocketSnapshotMessage
    | WebsocketEventsMessage;

export function parseWebsocketMessage(raw: unknown): WebsocketMessage | null {
    const result = v.safeParse(websocketMessageSchema, raw);
    if (!result.success) {
        console.error(
            "WebSocket message validation failed:\n" +
            JSON.stringify(result.issues[0], null, 2),
        );
        console.log(raw)
        return null;
    }
    return result.output as WebsocketMessage;
}