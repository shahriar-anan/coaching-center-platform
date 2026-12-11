"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatMoney, formatNumber } from "@/lib/format";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";

/**
 * A purchasable product as one link card, with the mockup's lift and gold
 * border on hover. The price line says so when no price is set. The footer bar at the bottom is part of the link.
 */
export function ProductCard({
  href,
  title,
  subtitle,
  pills,
  price,
  examCount,
  footer,
}: {
  href: string;
  title: string;
  subtitle?: string;
  pills?: ReactNode;
  price: number | null;
  examCount: number;
  footer?: ReactNode;
}) {
  const { t, locale } = useLocale();
  const priceText = formatMoney(price, locale);
  return (
    <Link
      href={href}
      prefetch
      className={cn(
        "group grid gap-3 overflow-hidden rounded-card border border-border bg-card p-4 fx-transition duration-200 ease-out hover:-translate-y-0.5 hover:border-accent",
        fx.liftCard,
        fx.borderAccent,
        fx.press,
      )}
    >
      <div className="grid gap-1">
        <span className="text-card-title font-bold text-text fx-transition fx:group-hover:text-text-accent">{title}</span>
        {subtitle ? <span className="text-meta text-muted">{subtitle}</span> : null}
      </div>
      {pills ? <div className="flex flex-wrap gap-2">{pills}</div> : null}
      <div className="flex flex-wrap items-center justify-between gap-2 text-meta">
        <span className="tabular-nums text-muted">
          {t("common.purchase.shared.examCount", { count: formatNumber(examCount, locale) })}
        </span>
        <span className="font-semibold tabular-nums text-card-title text-text">
          {priceText ?? t("common.purchase.shared.noPrice")}
        </span>
      </div>
      {footer ? <div>{footer}</div> : null}
      <div className="-mx-4 -mb-4 mt-1 flex items-center justify-between gap-2 border-t border-border px-4 py-3 text-meta font-semibold text-text-accent">
        <span>{t("catalog.card.details")}</span>
        <ArrowRight aria-hidden="true" className={cn("size-4 shrink-0", fx.arrowSlide)} />
      </div>
    </Link>
  );
}
