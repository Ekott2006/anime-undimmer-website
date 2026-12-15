import { z } from "zod";
import type { JobFormMode, JobUpsertForm } from "#lib/types";

// All timestamps in the domain are Unix seconds; the scene window is expressed
// in seconds too. 86,400s = 24h, the maximum allowed scene boundary.
const MAX_SCENE_SECONDS = 86_400;

const mkvFile = z
  .instanceof(File, { message: "A video file is required." })
  .refine((file) => file.name.toLowerCase().endsWith(".mkv"), "Only .mkv files are accepted.");

const customSceneStartSec = z
  .number()
  .int("Start time must be a whole number.")
  .min(0, "Start time cannot be negative.")
  .max(MAX_SCENE_SECONDS, "Start time cannot exceed 24 hours (86400s).")
  .nullable();

const customSceneEndSec = z
  .number()
  .int("End time must be a whole number.")
  .min(0, "End time cannot be negative.")
  .max(MAX_SCENE_SECONDS, "End time cannot exceed 24 hours (86400s).")
  .nullable();

const customSceneFactor = z.number().gt(0, "Factor must be greater than 0.").nullable();

const outputFilename = z
  .string()
  .trim()
  .min(3, "Output filename must be at least 3 characters.")
  .max(255, "Output filename must be at most 255 characters.");

/**
 * Build the Zod schema for the create/edit form.
 *
 * The schema is identical for both modes except for the input-video rule:
 * - create: an input video is required.
 * - edit:   the input file may stay null, meaning "keep the existing video".
 *
 * Both modes accept a `.mkv` replacement file. The input file is kept nullable
 * at the type level (so the edit case can represent "retain") and the
 * create-specific "required" rule is enforced via superRefine, attached to the
 * inputFile field.
 */
export function jobUpsertSchema(mode: JobFormMode) {
  return z
    .object({
      inputFile: mkvFile.nullable(),
      outputFilename,
      onlyPlot: z.boolean(),
      customSceneStartSec,
      customSceneEndSec,
      customSceneFactor,
    })
    .superRefine((data, ctx) => {
      if (mode === "create" && data.inputFile == null) {
        ctx.addIssue({
          code: "custom",
          path: ["inputFile"],
          message: "An input video (.mkv) is required.",
        });
      }

      // Custom scene range validation. Only enforced when an end time is
      // supplied: a missing start time is treated as zero, and the end
      // time must be strictly greater than the start time. The error is
      // attached to the end-time field as specified.
      if (data.customSceneEndSec != null) {
        const start = data.customSceneStartSec ?? 0;
        if (data.customSceneEndSec <= start) {
          ctx.addIssue({
            code: "custom",
            path: ["customSceneEndSec"],
            message: "End time must be greater than the start time.",
          });
        }
      }
    });
}

export type JobUpsertSchema = ReturnType<typeof jobUpsertSchema>;

// Re-export the canonical form type for convenience.
export type { JobUpsertForm };
