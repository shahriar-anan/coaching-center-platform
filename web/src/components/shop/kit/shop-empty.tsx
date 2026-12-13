"use client";

import { BookOpen } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";

/** A quiet panel for an empty list, with an optional action below. */
export function ShopEmpty({ message, children }: { message?: string; children?: React.ReactNode }) {
  const { t } = useLocale();
  return (
    <div className="grid justify-items-center gap-3 rounded-card border border-dashed border-border-control bg-card px-4 py-10 text-center">
      <BookOpen aria-hidden="true" className="size-8 text-muted" />
      <p className="max-w-prose text-body text-muted">{message ?? t("shopCommon.empty")}</p>
      {children}
    </div>
  );
}
