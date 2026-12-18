"use client";

import { cn } from "@/components/ui/cn";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import type { BookCard } from "@/lib/api/shop/types";

/**
 * The one badge on a book card's cover, by priority: the discount ("−13%"), then Best Seller, New and SYMAM LAW. A card with none of
 * these shows no badge. The book page keeps the full list of badges.
 */
export function CardBadge({ book, className }: { book: Pick<BookCard, "badges" | "price">; className?: string }) {
  const { t, locale } = useLocale();
  const base = "inline-flex items-center rounded-full px-2.5 py-0.5 text-pill font-bold shadow-elev-1";
  if (book.price.discountPercent > 0 && book.price.price < book.price.listPrice) {
    const percent = formatNumber(book.price.discountPercent, locale);
    return (
      <span className={cn(base, "bg-danger text-white", className)}>
        <span aria-hidden="true">−{percent}%</span>
        <span className="sr-only">{t("shopCommon.price.off", { percent })}</span>
      </span>
    );
  }
  const badge = (["BEST", "NEW", "OWN"] as const).find((value) => book.badges.includes(value));
  if (!badge) return null;
  const tone = badge === "BEST" ? "bg-[#fde7d6] text-[#8a3a0b]" : "bg-card text-text-accent";
  return <span className={cn(base, tone, className)}>{t(`shopCommon.badge.${badge}`)}</span>;
}
