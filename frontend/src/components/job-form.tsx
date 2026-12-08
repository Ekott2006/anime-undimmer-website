import { createForm, Form, reset, type SubmitHandler } from "@formisch/solid/v2";
import { createJobApiJobsPost, createJobEasyApiJobsEasyPost } from "~/api";
import { httpErrorToast } from "~/components/error-handling";
import { FieldInput } from "./form/custom-field";
import { JobSchema } from "./form/job-schema";
import { Button } from "./ui/button";
import { toast } from "./ui/toast";
import { onSettled } from "solid-js";

export default function JobForm() {
  const jobForm = createForm({
    schema: JobSchema,
    initialInput: {
      only_plot: false,
    },
  });

  const handleSubmit: SubmitHandler<typeof JobSchema> = async (output) => {
    const input_file = output.input_file
    const body = {
      output_filename: output.output_filename,
      only_plot: output.only_plot,
      custom_scene_start_sec: output.custom_scene_start_sec,
      custom_scene_end_sec: output.custom_scene_end_sec,
      custom_scene_factor: output.custom_scene_factor,
    };

    const { error } = await createJobApiJobsPost({ body: { input_file, body: JSON.stringify(body) } });
    if (error) {
      httpErrorToast({ error })
      return;
    }

    toast.success("Job Created Successfully")
    reset(jobForm);
  };

  const handleClick = async () => {
    for (let index = 0; index < 5; index++) {
      const { error } = await createJobEasyApiJobsEasyPost();
      if (error) {
        httpErrorToast({ error })
        return;
      }

      toast.success("Job Created Successfully")
    }
  }


  return (
    <Form of={jobForm} class="space-y-5" onSubmit={handleSubmit}>
      <FieldInput
        of={jobForm}
        path={["input_file"]}
        label="Input File"
        type="file"
        accept=".mkv"
        required
      />

      <FieldInput
        of={jobForm}
        path={["output_filename"]}
        label="Output File Name"
        type="text"
        minlength="1"
        maxlength="255"
        required
      />

      <FieldInput
        of={jobForm}
        path={["only_plot"]}
        orientation="horizontal"
        label="Only Plot"
        kind="checkbox"
      />

      <div class="grid grid-cols-3 gap-4">
        <p class="col-span-3">Custom Scene</p>

        <FieldInput
          of={jobForm}
          path={["custom_scene_start_sec"]}
          label="Start (sec)"
          type="number"
          min="0"
          max="86400"
          step="1"
        />

        <FieldInput
          of={jobForm}
          path={["custom_scene_end_sec"]}
          label="End (sec)"
          type="number"
          min="0"
          max="86400"
          step="1"
        />

        <FieldInput
          of={jobForm}
          path={["custom_scene_factor"]}
          label="Factor"
          type="number"
          min="0.000001"
          step="any"
        />
      </div>

      <Button type="submit" class="w-full">
        Submit
      </Button>
      <Button type="button" class="w-full" variant={"outline"} onClick={handleClick}>Submit Easy</Button>
    </Form>
  );
}