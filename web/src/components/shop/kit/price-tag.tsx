"use client";

import { cn } from "@/components/ui/cn";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import type { Price } from "@/lib/api/shop/types";

/**
 * The price, with the list price struck through and a "% off" chip when it is lower. `size="detail"` is the buy card; the end
 * date of a sale shows only there.
 */
export function PriceTag({ price, size = "card", className }: { price: Price; size?: "card" | "detail"; className?: string }) {
  const { t, locale } = useLocale();
  const reduced = price.price < price.listPrice;
  return (
    <span className={cn("flex flex-wrap items-baseline gap-x-2 gap-y-0.5", className)}>
      <span className={cn("tabular-nums font-extrabold text-text-accent", size === "detail" ? "text-title" : "text-card-title")}>
        {formatMoney(price.price, locale)}
      </span>
      {reduced ? (
        <>
          <s className="text-meta tabular-nums text-muted">
            <span className="sr-only">{t("shopCommon.price.list")} </span>
            {formatMoney(price.listPrice, locale)}
          </s>
          <span className="rounded-control bg-ok/10 px-1.5 py-0.5 text-pill font-bold text-ok-text">
            {t("shopCommon.price.off", { percent: formatNumber(price.discountPercent, locale) })}
          </span>
        </>
      ) : null}
      {price.source === "STUDENT" ? <span className="basis-full text-meta font-semibold text-ok-text">{t("shopCommon.price.student")}</span> : null}
      {size === "detail" && price.endsAt ? (
        <span className="basis-full text-meta text-muted">{t("shopCommon.price.until", { date: formatDate(price.endsAt, locale, { year: "auto" }) })}</span>
      ) : null}
    </span>
  );
}
