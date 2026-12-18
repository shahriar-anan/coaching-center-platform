"use client";

import { useCallback, useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";

/**
 * The progress of one upload: `percent` is null while nothing is uploading. Pass `onProgress` to the upload call, `start` just before
 * it and `done` when it ends, whether it worked or failed.
 */
export function useUploadProgress() {
  const [percent, setPercent] = useState<number | null>(null);
  const start = useCallback(() => setPercent(0), []);
  const done = useCallback(() => setPercent(null), []);
  return { percent, onProgress: setPercent, start, done };
}

/** A bar with the percentage as text ("Uploading… 42%"). Renders nothing when `percent` is null. */
export function UploadProgress({ percent }: { percent: number | null }) {
  const { t, locale } = useLocale();
  if (percent === null) return null;
  const label = t("common.file.uploading", { percent: formatNumber(percent, locale) });
  return (
    <div className="grid gap-1.5">
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={label} className="h-2 overflow-hidden rounded-full bg-border">
        <div className="h-full bg-action transition-[width] duration-200" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-meta text-muted">{label}</p>
    </div>
  );
}
