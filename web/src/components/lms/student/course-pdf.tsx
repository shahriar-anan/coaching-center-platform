"use client";

import { useState } from "react";
import { Download, FileText } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { lmsBlob } from "@/lib/api/lms/request";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import { Button } from "@/components/ui/button";

function sizeText(bytes: number, locale: "en" | "bn") {
  return bytes >= 1_000_000
    ? `${formatNumber(Math.round(bytes / 100_000) / 10, locale)} MB`
    : `${formatNumber(Math.max(1, Math.round(bytes / 1000)), locale)} KB`;
}

/**
 * A course PDF in the existing viewer (the older-phone fix of 22 Nov), with the student's name line in the strips above and below
 * each page. A Download button shows only when the file allows it (plan, question 8).
 */
export function CoursePdf({
  path,
  name,
  byteSize,
  downloadable,
  studentLine,
  startOpen = false,
}: {
  path: string;
  name: string;
  byteSize: number;
  downloadable: boolean;
  studentLine?: string;
  startOpen?: boolean;
}) {
  const { t, locale } = useLocale();
  const [open, setOpen] = useState(startOpen);
  const [saving, setSaving] = useState(false);

  async function download() {
    setSaving(true);
    try {
      const blob = await lmsBlob(path);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-card p-3">
        <span className="flex min-w-0 items-center gap-2.5">
          <FileText aria-hidden="true" className="size-5 shrink-0 text-accent" />
          <span className="grid min-w-0">
            <span className="truncate font-semibold">{name}</span>
            <span className="text-meta text-muted">PDF · {sizeText(byteSize, locale)}</span>
          </span>
        </span>
        <span className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setOpen((value) => !value)}>
            {open ? t("courses.pdf.close") : t("courses.pdf.open")}
          </Button>
          {downloadable ? (
            <Button size="sm" variant="ghost" loading={saving} onClick={() => void download()}>
              <Download aria-hidden="true" className="size-4" />
              {t("courses.pdf.download")}
            </Button>
          ) : null}
        </span>
      </div>
      {open ? (
        <PdfViewer load={(options) => lmsBlob(path, options)} cacheKey={path} fileKind="other" studentLine={studentLine} label={name} />
      ) : null}
    </div>
  );
}
