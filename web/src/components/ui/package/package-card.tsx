"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import type { PriceView } from "@/lib/api/exam/types";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { PackageCover } from "@/components/ui/package/package-cover";
import { Pill } from "@/components/ui/pill";
import { PriceLine } from "@/components/student/catalog/price-line";
import { priceLabel, pricingOf } from "@/components/student/catalog/price-view";

/**
 * A package in a grid: a 16:9 cover, the title and summary (each at most two lines), and one
 * meta row with the exam count and the price. The price is the same line the detail page shows, so a
 * discounted package carries its discount chip, struck list price and end date. Long text is clamped,
 * never pushed out of the card.
 */
export function PackageCard({
  href,
  cover,
  type,
  title,
  summary,
  examCount,
  price,
  pricing,
  footer,
  highlightDiscount = false,
  countLabel,
}: {
  href: string;
  cover: string | null;
  type: "MCQ" | "WRITTEN" | null;
  title: string;
  summary?: string | null;
  examCount: number;
  price: number | null;
  /** The package's `pricing` object, which carries the discount. Falls back to the bare `price` when absent. */
  pricing?: PriceView | null;
  footer?: ReactNode;
  /** Marks a package on discount with a gold edge and a "% off" tag on the cover, as the homepage's package section does. */
  highlightDiscount?: boolean;
  /** Replaces the exam count, for a course package ("3 courses"). */
  countLabel?: string;
}) {
  const { t, locale } = useLocale();
  const label = priceLabel(pricingOf(pricing, price));
  const isFree = label.kind === "free" || price === 0;
  const offer = highlightDiscount && label.kind === "discounted" ? label.percent : null;
  return (
    <Link
      href={href}
      prefetch
      className={cn(
        "group flex h-full min-w-0 flex-col overflow-hidden rounded-card bg-card fx-transition duration-200 ease-out hover:-translate-y-0.5 hover:border-accent",
        offer !== null ? "border-2 border-accent shadow-[0_0_0_4px_color-mix(in_oklab,var(--accent)_18%,transparent)]" : "border border-border",
        fx.liftCard,
        fx.borderAccent,
        fx.press,
      )}
    >
      <div className="relative">
        <PackageCover src={cover} alt={t("catalog.package.coverAlt", { title })} type={type} title={title} className="rounded-none" />
        {isFree ? (
          <div className="absolute start-3 top-3">
            <Pill tone="ok">{t("catalog.price.free")}</Pill>
          </div>
        ) : null}
        {offer !== null ? (
          <span className="absolute end-3 top-3 rounded-full bg-accent px-3 py-1 text-pill font-extrabold text-on-accent shadow-elev-2">
            {t("catalog.price.discount", { percent: formatNumber(offer, locale) })}
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <p className="line-clamp-2 text-card-title font-bold leading-snug text-text group-hover:text-text-accent fx-transition fx:group-hover:text-text-accent">
          {title}
        </p>
        {summary ? <p className="line-clamp-2 text-body leading-relaxed text-muted">{summary}</p> : null}
        {/* Wraps instead of squeezing: on a narrow card the price (with its discount and end date) drops under the count. */}
        <div className="mt-auto flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border pt-3 text-meta">
          <span className="min-w-0 tabular-nums text-muted">
            {countLabel ?? t("common.purchase.shared.examCount", { count: formatNumber(examCount, locale) })}
          </span>
          <span className="min-w-0 max-w-full text-end">
            <PriceLine label={label} endOnOwnLine />
          </span>
        </div>
        {footer ? <div>{footer}</div> : null}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3 text-meta font-semibold text-text-accent">
        <span>{t("catalog.card.details")}</span>
        <ArrowRight aria-hidden="true" className={cn("size-4 shrink-0", fx.arrowSlide)} />
      </div>
    </Link>
  );
}
