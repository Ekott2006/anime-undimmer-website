import * as v from "valibot";

const ONE_DAY_IN_SECONDS = 86400;

const optionalNumberInRange = (min: number, max: number) =>
  v.optional(
    v.pipe(
      v.number(),
      v.minValue(min),
      v.maxValue(max),
    ),
  );

export const JobSchema = v.pipe(
  v.object({
    input_file: v.pipe(
      v.file("Input file is required"),
      v.minSize(1, "Input file cannot be empty"),
    ),
    output_filename: v.pipe(
      v.string(),
      v.trim(),
      v.minLength(3, "Output file name is required"),
      v.maxLength(255, "Output file name must be 255 characters or fewer"),
    ),
    only_plot: v.optional(v.boolean(), false),
    custom_scene_start_sec: optionalNumberInRange(0, ONE_DAY_IN_SECONDS),
    custom_scene_end_sec: optionalNumberInRange(0, ONE_DAY_IN_SECONDS),
    custom_scene_factor: v.optional(
      v.pipe(
        v.number(),
        v.gtValue(0, "Factor must be greater than 0"),
      ),
    ),
  }),
  v.transform((data) => {
    if (data.custom_scene_end_sec === undefined) {
      return data;
    }
    return {
      ...data,
      custom_scene_start_sec: data.custom_scene_start_sec ?? 0,
    };
  }),
  v.forward(
    v.check(
      (data) =>
        data.custom_scene_end_sec === undefined ||
        data.custom_scene_end_sec > (data.custom_scene_start_sec ?? 0),
      "Custom Scene End Scene must be greater than Custom Scene Start Scene (default 0)",
    ),
    ["custom_scene_end_sec"],
  ),
);