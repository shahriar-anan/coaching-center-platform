import { apiBlob, apiRequest, apiUpload, type FileOptions } from "@/lib/api/client";

type LmsInit = { method?: string; body?: unknown; signal?: AbortSignal };

/** Every course call goes through here: a normal API call (see ./types.ts for the shapes). */
export function lmsRequest<T>(path: string, init: LmsInit = {}): Promise<T> {
  return apiRequest<T>(path, { method: init.method, body: init.body, signal: init.signal });
}

/** A course PDF (material, attachment, routine) as a Blob, for the PDF viewer. */
export function lmsBlob(path: string, options: FileOptions = {}): Promise<Blob> {
  return apiBlob(path, options);
}

/** What `POST /api/v1/staff/lms/uploads` returns (contracts.md section 3). `storedName` goes in the draft; `url` shows an image. */
export type LmsUploaded = { storedName: string; name: string; byteSize: number; url: string };

/** Sends one PDF or picture to the staff upload route, with progress. */
export async function lmsUpload(file: File, kind: "PDF" | "IMAGE", onProgress?: (percent: number) => void): Promise<LmsUploaded> {
  const path = "/api/v1/staff/lms/uploads";
  const form = new FormData();
  form.append("file", file);
  form.append("kind", kind);
  return apiUpload<LmsUploaded>(path, form, { onProgress });
}
