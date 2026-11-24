import { apiBlob, apiRequest, apiUpload, type FileOptions } from "@/lib/api/client";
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

/** What `POST /api/v1/staff/lms/uploads` returns (contracts.md section 3). `storedName` goes in the draft; `url` shows an image. */
export type LmsUploaded = { storedName: string; name: string; byteSize: number; url: string };

/**
 * Sends one PDF or picture to the staff upload route, with progress for the real API. In the preview the store answers with a made-up
 * stored name; an image gets an address in this browser so the preview can show it (it lasts until the page is closed).
 */
export async function lmsUpload(file: File, kind: "PDF" | "IMAGE", onProgress?: (percent: number) => void): Promise<LmsUploaded> {
  const path = "/api/v1/staff/lms/uploads";
  if (lmsPreview) {
    const uploaded = await previewRequest<LmsUploaded>(path, { method: "POST", body: { name: file.name, byteSize: file.size, kind } });
    onProgress?.(100);
    return kind === "IMAGE" ? { ...uploaded, url: URL.createObjectURL(file) } : uploaded;
  }
  const form = new FormData();
  form.append("file", file);
  form.append("kind", kind);
  return apiUpload<LmsUploaded>(path, form, { onProgress });
}
