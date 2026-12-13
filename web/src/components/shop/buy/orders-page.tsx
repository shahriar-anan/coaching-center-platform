"use client";

import Link from "next/link";
import { ErrorState } from "@/components/ui/error-state";
import { Pill, type PillTone } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { useMyOrders } from "@/lib/api/shop/buy";
import type { MyOrderRow, OrderStatus } from "@/lib/api/shop/types";
import { BookCover } from "@/components/shop/kit/book-cover";
import { ShopEmpty } from "@/components/shop/kit/shop-empty";

/** Orders that will never be paid or delivered: they owe nothing, so they are not called "Paid" either. */
const DEAD: ReadonlySet<string> = new Set(["CANCELLED", "RETURNED", "EXPIRED"]);

/** The tone of a status pill: waiting is a warning, finished is ok, cancelled or returned is a danger. */
const statusTone: Record<OrderStatus, PillTone> = {
  AWAITING_PAYMENT: "warn",
  PLACED: "accent",
  CONFIRMED: "accent",
  PACKED: "accent",
  SHIPPED: "accent",
  READY_FOR_PICKUP: "accent",
  DELIVERED: "ok",
  COLLECTED: "ok",
  CANCELLED: "danger",
  RETURNED: "danger",
  EXPIRED: "muted",
};

/** The student's book orders, newest first. Each row opens the order. */
export function MyBookOrders() {
  const { t } = useLocale();
  const orders = useMyOrders();

  return (
    <div className="grid gap-5">
      <h1 className="text-title font-extrabold text-text">{t("shopBuy.orders.title")}</h1>
      {orders.isError ? <ErrorState onRetry={() => void orders.refetch()} error={orders.error} /> : null}
      {orders.isPending ? <Skeleton variant="card" count={3} /> : null}
      {orders.data && orders.data.length === 0 ? (
        <ShopEmpty message={t("shopBuy.orders.empty")}>
          <p className="max-w-prose text-meta text-muted">{t("shopBuy.orders.emptyBody")}</p>
          <Button variant="secondary" href="/books">
            {t("shopBuy.orders.browse")}
          </Button>
        </ShopEmpty>
      ) : null}
      {orders.data && orders.data.length > 0 ? (
        <ul className="grid gap-3">
          {orders.data.map((row) => (
            <li key={row.id}>
              <OrderRow row={row} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function OrderRow({ row }: { row: MyOrderRow }) {
  const { t, locale } = useLocale();
  return (
    <Link
      href={`/books/orders/${row.id}`}
      className="flex min-w-0 gap-4 rounded-card border border-border bg-card p-3 fx-transition hover:border-accent sm:p-4"
    >
      <div className="w-16 shrink-0 sm:w-20">
        <BookCover src={row.coverUrl} title={row.orderNo} />
      </div>
      <div className="grid min-w-0 flex-1 content-start gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-label font-bold text-text">{row.orderNo}</span>
          <Pill tone={statusTone[row.status]}>{t(`shopBuy.status.${row.status}`)}</Pill>
        </div>
        <p className="text-meta text-muted">
          {t("shopBuy.orders.orderedOn", { date: formatDate(row.createdAt, locale, { year: "auto" }) })} ·{" "}
          {t("shopBuy.orders.items", { count: formatNumber(row.itemCount, locale) })}
        </p>
        <p className="flex flex-wrap items-baseline justify-between gap-2 text-label">
          <span className="font-bold tabular-nums text-text">{formatMoney(row.total, locale)}</span>
          {row.due > 0 ? (
            <span className="font-semibold text-warn">{t("shopBuy.orders.due", { amount: formatMoney(row.due, locale) ?? "" })}</span>
          ) : DEAD.has(row.status) ? null : (
            <span className="text-meta text-ok-text">{t("shopBuy.orders.paid")}</span>
          )}
        </p>
      </div>
    </Link>
  );
}
