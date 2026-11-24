import { apiBlob, apiRequest, type FileOptions } from "@/lib/api/client";
import { lmsPreview } from "@/lib/config";
import { previewBlob, previewRequest } from "@/lib/api/lms/preview/store";

type LmsInit = { method?: string; body?: unknown; signal?: AbortSignal };

/**
 * Every course call goes through here. In the stage U preview it is answered from the sample data in the browser; otherwise it is a
 * normal API call. The paths and shapes are the same either way (see ./types.ts).
 */
export function lmsRequest<T>(path: string, init: LmsInit = {}): Promise<T> {
  if (lmsPreview) {
    return previewRequest<T>(path, { method: init.method, body: init.body });
  }
  return apiRequest<T>(path, { method: init.method, body: init.body, signal: init.signal });
}

/** A course PDF (material, attachment, routine) as a Blob, for the PDF viewer. */
export function lmsBlob(path: string, options: FileOptions = {}): Promise<Blob> {
  if (lmsPreview) {
    return previewBlob(path);
  }
  return apiBlob(path, options);
}
