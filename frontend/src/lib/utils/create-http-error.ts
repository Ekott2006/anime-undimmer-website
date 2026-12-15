import { toast } from "svelte-sonner";

export function createHttpError(isError: boolean, error: any, operation: string) {
  if (!isError) {
    return;
  }

  console.error(operation, error);
  toast.error("Failed to Create Post");
}
