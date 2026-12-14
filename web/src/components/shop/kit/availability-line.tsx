"use client";

import { cn } from "@/components/ui/cn";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import type { Availability } from "@/lib/api/shop/types";

const tones: Record<Availability, string> = { IN_STOCK: "text-ok-text", LOW: "text-warn", OUT_OF_STOCK: "text-danger" };
const dots: Record<Availability, string> = { IN_STOCK: "bg-ok", LOW: "bg-warn", OUT_OF_STOCK: "bg-danger" };

/** "In stock", "Only 2 left" or "Out of stock": a word with a dot, so colour is never the only signal. */
export function AvailabilityLine({ availability, stockLeft, className }: { availability: Availability; stockLeft?: number | null; className?: string }) {
  const { t, locale } = useLocale();
  const text =
    availability === "OUT_OF_STOCK"
      ? t("shopCommon.availability.out")
      : availability === "LOW" && stockLeft
        ? stockLeft === 1
          ? t("shopCommon.availability.lowOne")
          : t("shopCommon.availability.low", { count: formatNumber(stockLeft, locale) })
        : t("shopCommon.availability.inStock");
  return (
    <p className={cn("flex items-center gap-1.5 text-meta font-semibold", tones[availability], className)}>
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", dots[availability])} />
      {text}
    </p>
  );
}
