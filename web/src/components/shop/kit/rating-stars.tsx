"use client";

import { Stars } from "@/components/ui/stars";
import { cn } from "@/components/ui/cn";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import type { Rating } from "@/lib/api/shop/types";

/** Five stars with the number of reviews. Nothing shows without a rating. */
export function RatingStars({ rating, className }: { rating?: Rating | null; className?: string }) {
  const { t, locale } = useLocale();
  if (!rating) return null;
  const average = formatNumber(rating.average, locale, { decimals: 1 });
  const count = formatNumber(rating.count, locale);
  return (
    <p className={cn("flex items-center gap-1.5 text-meta", className)}>
      <Stars value={rating.average} label={t("shopCommon.rating", { average, count })} />
      <span aria-hidden="true" className="font-semibold text-text">{average}</span>
      <span aria-hidden="true" className="text-muted">({count})</span>
    </p>
  );
}
