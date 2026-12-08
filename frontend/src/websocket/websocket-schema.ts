import * as v from "valibot";
// FIXME: Simplify this
export const progressMessageSchema = v.object({
    id: v.union([v.string(), v.number()]),
    value: v.number(),
    description: v.nullish(v.string()),
    type: v.optional(v.literal("Progress"), "Progress"),
});

export const downloadMessageSchema = v.object({
    link: v.string(),
    type: v.optional(v.literal("Download"), "Download"),
});

export const basicMessageSchema = v.object({
    text: v.string(),
    type: v.optional(v.literal("Basic"), "Basic"),
});

export const errorMessageSchema = v.object({
    message: v.string(),
    type: v.optional(v.literal("Error"), "Error"),
});

export const callbackMessageSchema = v.variant("type", [
    basicMessageSchema,
    progressMessageSchema,
    downloadMessageSchema,
    errorMessageSchema,
]);

export const processingStatusSchema = v.string();

export const videoProcessingDataSchema = v.looseObject({});
export const jobDataSchema = v.object({
    input_file: v.string(),
    output_file: v.string(),
    only_plot: v.boolean(),
    custom_scene: v.nullable(v.string()),
    thumbnail: v.string(),
    output_dir: v.string(),
});


export const broadcasterEventDataSchema = v.object({
    status: processingStatusSchema,
    job_id: v.string(),
    event: v.nullable(callbackMessageSchema),
});

export const websocketEventsMessageSchema = v.object({
    type: v.literal("events"),
    events: v.array(broadcasterEventDataSchema),
});

export const jobStatusSchema = v.picklist([
  "queued",
  "running",
  "completed",
  "failed",
  "cancelled",
]);

export const jobSchema = v.looseObject({
    id: v.string(),
    data: jobDataSchema,
    events: v.array(callbackMessageSchema),
    status: jobStatusSchema,
    created_at: v.number(),
    started_at: v.nullable(v.number()),
    finished_at: v.nullable(v.number()),
});
export const websocketSnapshotMessageSchema = v.object({
    type: v.literal("snapshot"),
    id: v.string(),
    job: jobSchema,
});

export const websocketSnapshotListMessageSchema = v.object({
    type: v.literal("snapshots"),
    jobs: v.array(jobSchema),
});

export const websocketMessageSchema = v.pipe(
    v.string(),
    v.parseJson(),
    v.variant("type", [
        websocketSnapshotListMessageSchema,
        websocketSnapshotMessageSchema,
        websocketEventsMessageSchema,
    ])
);