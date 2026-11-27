"use client";

import { useState } from "react";
import { FileDrop, type FileDropValue } from "@/components/ui/file-drop";
import { lmsUpload, type LmsUploaded } from "@/lib/api/lms/request";
import { useErrorText } from "./lms-common";

/**
 * A PDF or picture picker that sends the file to the server as soon as it is chosen (`POST /api/v1/staff/lms/uploads`, progress
 * shown). `onUploaded` gets what the server stored; the draft keeps it when the editor saves.
 */
export function LmsFileDrop({
  kind,
  accept,
  maxBytes,
  id,
  file,
  onUploaded,
}: {
  kind: "PDF" | "IMAGE";
  accept: "pdf" | "image";
  maxBytes: number;
  id?: string;
  /** The file already in the draft, if any. */
  file?: FileDropValue;
  onUploaded: (uploaded: LmsUploaded) => void;
}) {
  const errorText = useErrorText();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(picked: File) {
    setError(null);
    setProgress(0);
    try {
      onUploaded(await lmsUpload(picked, kind, setProgress));
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setProgress(null);
    }
  }

  return (
    <FileDrop
      accept={accept}
      maxBytes={maxBytes}
      id={id}
      file={file}
      uploading={progress !== null}
      progress={progress ?? undefined}
      error={error ?? undefined}
      onFile={(picked) => void send(picked)}
    />
  );
}
