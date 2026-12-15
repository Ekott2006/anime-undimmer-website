import type { JobUpsertForm } from "#lib/types.ts";
import {
  createCancelJobApiJobsJobIdCancelPost,
  createCreateJobApiJobsPost,
  createDeleteJobApiJobsJobIdDelete,
  createEditJobApiJobsJobIdPatch,
} from "../../api/backend.ts";
import { createHttpError } from "#lib/utils/create-http-error.ts";

type CreateCallbacksParams = {
  onCreate?: (jobId: string) => Promise<void>;
  onCancel?: (jobId: string) => Promise<void>;
  onEdit?: (jobId: string) => Promise<void>;
  onDelete?: (jobId: string) => Promise<void>;
};

export function createCallbacks(params: CreateCallbacksParams = {}) {
  const createJobMutation = createCreateJobApiJobsPost();
  const editJobMutation = createEditJobApiJobsJobIdPatch();
  const cancelJobMutation = createCancelJobApiJobsJobIdCancelPost();
  const deleteJobMutation = createDeleteJobApiJobsJobIdDelete();

  async function onCreate(formData: JobUpsertForm): Promise<void> {
    const body = {
      output_filename: formData.outputFilename,
      only_plot: formData.onlyPlot,
      custom_scene_start_sec: formData.customSceneStartSec,
      custom_scene_end_sec: formData.customSceneEndSec,
      custom_scene_factor: formData.customSceneFactor,
    };
    if (!formData.inputFile) {
      throw new Error("Input File is required");
    }
    await createJobMutation.mutateAsync({
      data: { input_file: formData.inputFile, body: JSON.stringify(body) },
    });

    const { error, isError, data } = createJobMutation;
    createHttpError(isError, error, "CREATE JOB");
    if (!isError && data?.data && typeof data.data === "string") {
      await params.onCreate?.(data?.data);
    }
  }

  async function onEdit(jobId: string, formData: JobUpsertForm): Promise<void> {
    const body = {
      output_filename: formData.outputFilename,
      only_plot: formData.onlyPlot,
      custom_scene_start_sec: formData.customSceneStartSec,
      custom_scene_end_sec: formData.customSceneEndSec,
      custom_scene_factor: formData.customSceneFactor,
    };

    await editJobMutation.mutateAsync({
      jobId,
      data: { input_file: formData.inputFile, body: JSON.stringify(body) },
    });

    const { error, isError } = createJobMutation;
    createHttpError(isError, error, "EDIT JOB");
    await params.onEdit?.(jobId);
  }

  async function onCancel(jobId: string): Promise<void> {
    await cancelJobMutation.mutateAsync({ jobId });

    const { error, isError } = cancelJobMutation;
    createHttpError(isError, error, "CANCEL JOB");
    await params.onCancel?.(jobId);
  }

  async function onDelete(jobId: string): Promise<void> {
    await deleteJobMutation.mutateAsync({ jobId });

    const { error, isError } = deleteJobMutation;
    createHttpError(isError, error, "DELETE JOB");
    await params.onDelete?.(jobId);
  }

  return { onCreate, onEdit, onCancel, onDelete };
}
