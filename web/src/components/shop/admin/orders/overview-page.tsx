"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BookCover } from "@/components/shop/kit/book-cover";
import { AvailabilityLine } from "@/components/shop/kit/availability-line";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/i18n/locale-context";
import { useFormat } from "@/lib/format/use-format";
import { useStaffOverview } from "@/lib/api/shop/admin-orders";
import type { Overview, OverviewBook } from "@/lib/api/shop/types";
import { Panel } from "./panel";

const STOCK_HREF = "/staff/bookstore/stock";
const STOREFRONT_SEARCHES_HREF = "/staff/bookstore/storefront#searches";
const orderHref = (status: string) => `/staff/bookstore/orders?status=${status}`;

/** One sales period: the online and the offline sales of the same days. */
type SalesPeriod = { amount: number; orders: number };

/** The online and offline money of a period, added up. */
function periodTotal(online: SalesPeriod, offline: SalesPeriod): number {
  return Number(online.amount) + Number(offline.amount);
}

/** The three sales periods, as cells, and the cash still to collect. */
function SalesCards({ overview }: { overview: Overview }) {
  const { t } = useLocale();
  const { formatMoney } = useFormat();
  const periods = [
    { key: "today", label: t("shopAdmin.overview.sales.today"), online: overview.sales.today, offline: overview.offlineSales.today },
    { key: "days7", label: t("shopAdmin.overview.sales.days7"), online: overview.sales.days7, offline: overview.offlineSales.days7 },
    { key: "days30", label: t("shopAdmin.overview.sales.days30"), online: overview.sales.days30, offline: overview.offlineSales.days30 },
  ];
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {periods.map((period) => (
        <li key={period.key} className="grid gap-1 rounded-card border border-border bg-card p-4 shadow-[var(--card-shadow)]">
          <p className="text-meta font-bold text-muted">{period.label}</p>
          <p className="text-section font-semibold tabular-nums">{formatMoney(periodTotal(period.online, period.offline)) ?? ""}</p>
          <p className="text-meta text-muted tabular-nums">
            {t("shopAdmin.overview.sales.split", {
              online: formatMoney(period.online.amount) ?? "",
              offline: formatMoney(period.offline.amount) ?? "",
            })}
          </p>
          <p className="text-meta text-muted tabular-nums">
            {t("shopAdmin.overview.sales.counts", { orders: period.online.orders, sales: period.offline.orders })}
          </p>
        </li>
      ))}
      <li className="grid gap-1 rounded-card border border-border bg-card p-4 shadow-[var(--card-shadow)]">
        <p className="text-meta font-bold text-muted">{t("shopAdmin.overview.codDue")}</p>
        <p className="text-section font-semibold tabular-nums">{formatMoney(overview.codDue) ?? ""}</p>
      </li>
    </ul>
  );
}

/**
 * The three sales periods as bars, each as wide as its share of the 30-day total. The API gives totals only, not a day-by-day series,
 * so this is a comparison of periods, not a 30-day chart.
 */
function SalesBars({ overview }: { overview: Overview }) {
  const { t } = useLocale();
  const { formatMoney } = useFormat();
  const rows = [
    {
      key: "today",
      label: t("shopAdmin.overview.sales.today"),
      amount: periodTotal(overview.sales.today, overview.offlineSales.today),
    },
    {
      key: "days7",
      label: t("shopAdmin.overview.sales.days7"),
      amount: periodTotal(overview.sales.days7, overview.offlineSales.days7),
    },
    {
      key: "days30",
      label: t("shopAdmin.overview.sales.days30"),
      amount: periodTotal(overview.sales.days30, overview.offlineSales.days30),
    },
  ];
  const top = Math.max(...rows.map((row) => row.amount), 0);
  return (
    <Panel title={t("shopAdmin.overview.sales.chartTitle")}>
      {top <= 0 ? (
        <p className="text-meta text-muted">{t("shopAdmin.overview.sales.chartEmpty")}</p>
      ) : (
        <ol className="grid gap-3">
          {rows.map((row) => (
            <li key={row.key} className="grid gap-1">
              <span className="flex items-baseline justify-between gap-3 text-meta">
                <span className="text-muted">{row.label}</span>
                <span className="font-medium tabular-nums">{formatMoney(row.amount) ?? ""}</span>
              </span>
              <span aria-hidden="true" className="block h-3 w-full overflow-hidden rounded-full bg-bg">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round((row.amount / top) * 100)}%` }} />
              </span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

/** The steps waiting now. Each one opens the orders list at that status. */
function NeedsAction({ overview }: { overview: Overview }) {
  const { t } = useLocale();
  const rows = [
    { key: "placed", href: orderHref("PLACED"), count: overview.needAction.placed },
    { key: "toConfirmByPhone", href: orderHref("PLACED"), count: overview.needAction.toConfirmByPhone },
    { key: "toPack", href: orderHref("CONFIRMED"), count: overview.needAction.toPack },
    { key: "toShip", href: orderHref("PACKED"), count: overview.needAction.toShip },
    { key: "readyForPickup", href: orderHref("READY_FOR_PICKUP"), count: overview.needAction.readyForPickup },
  ];
  return (
    <Panel title={t("shopAdmin.overview.needAction.title")} action={<Link href={orderHref("NEEDS_ACTION")} className="inline-flex min-h-11 items-center text-action hover:underline">{t("shopAdmin.overview.needAction.open")}</Link>}>
      <ul className="grid">
        {rows.map((row) => (
          <li key={row.key} className="border-b border-border last:border-0">
            <Link href={row.href} className="flex min-h-11 items-center justify-between gap-3 py-2 hover:text-text-accent">
              <span>{t(`shopAdmin.overview.needAction.${row.key}`)}</span>
              <span className="font-semibold tabular-nums">{row.count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** One book row for the stock and sellers lists: small cover, title, and its stock word. */
function BookLine({ book, trailing }: { book: OverviewBook; trailing?: ReactNode }) {
  const { t } = useLocale();
  return (
    <li className="flex items-center gap-3 border-b border-border py-3 last:border-0">
      <div className="w-10 shrink-0">
        <BookCover src={book.coverUrl} title={book.title} />
      </div>
      <span className="grid min-w-0 flex-1 gap-1">
        <Link href={`/staff/bookstore/books/${book.id}`} className="truncate font-medium hover:text-text-accent">
          {book.title}
        </Link>
        {book.stockQty == null ? (
          <span className="text-meta text-muted">{t("shopAdmin.overview.stock.manual")}</span>
        ) : (
          <AvailabilityLine availability={book.availability} stockLeft={book.stockQty} />
        )}
      </span>
      {trailing ? <span className="shrink-0 text-end text-meta tabular-nums">{trailing}</span> : null}
    </li>
  );
}

function StockPanel({ overview }: { overview: Overview }) {
  const { t } = useLocale();
  return (
    <Panel
      title={t("shopAdmin.overview.stock.title")}
      action={<Link href={STOCK_HREF} className="inline-flex min-h-11 items-center text-action hover:underline">{t("shopAdmin.overview.stock.viewAll")}</Link>}
    >
      <p className="text-meta text-muted tabular-nums">{t("shopAdmin.overview.stock.outCount", { count: overview.outOfStock })}</p>
      {overview.lowStock.length === 0 ? (
        <p className="text-meta text-muted">{t("shopAdmin.overview.stock.empty")}</p>
      ) : (
        <ul>
          {overview.lowStock.map((book) => (
            <BookLine key={book.id} book={book} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function TopSellers({ overview }: { overview: Overview }) {
  const { t } = useLocale();
  return (
    <Panel title={t("shopAdmin.overview.topSellers.title")}>
      {overview.topSellers.length === 0 ? (
        <p className="text-meta text-muted">{t("shopAdmin.overview.topSellers.empty")}</p>
      ) : (
        <ul>
          {overview.topSellers.map((row) => (
            <BookLine key={row.book.id} book={row.book} trailing={t("shopAdmin.overview.topSellers.units", { count: row.units })} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function SearchMisses({ overview }: { overview: Overview }) {
  const { t } = useLocale();
  return (
    <Panel
      title={t("shopAdmin.overview.searchMisses.title")}
      action={<Link href={STOREFRONT_SEARCHES_HREF} className="inline-flex min-h-11 items-center text-action hover:underline">{t("shopAdmin.overview.searchMisses.open")}</Link>}
    >
      {overview.searchMisses.length === 0 ? (
        <p className="text-meta text-muted">{t("shopAdmin.overview.searchMisses.empty")}</p>
      ) : (
        <ul>
          {overview.searchMisses.map((miss) => (
            <li key={miss.query} className="flex items-center justify-between gap-3 border-b border-border py-3 last:border-0">
              <span className="min-w-0 truncate">{miss.query}</span>
              <span className="shrink-0 text-meta tabular-nums text-muted">{t("shopAdmin.overview.searchMisses.count", { count: miss.count })}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Waiting({ overview }: { overview: Overview }) {
  const { t } = useLocale();
  return (
    <Panel title={t("shopAdmin.overview.waiting.title")}>
      {overview.waiting.length === 0 ? (
        <p className="text-meta text-muted">{t("shopAdmin.overview.waiting.empty")}</p>
      ) : (
        <ul>
          {overview.waiting.map((row) => (
            <li key={row.bookId} className="flex items-center justify-between gap-3 border-b border-border py-3 last:border-0">
              <Link href={`/staff/bookstore/books/${row.bookId}`} className="min-w-0 truncate hover:text-text-accent">
                {row.title}
              </Link>
              <span className="shrink-0 text-meta tabular-nums text-muted">{t("shopAdmin.overview.waiting.count", { count: row.waiting })}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** The bookstore's staff front page: sales, what needs a step, the stock and the buyers' searches. */
export function ShopOverview() {
  const { t } = useLocale();
  const overview = useStaffOverview();

  if (overview.isPending) {
    return <Skeleton variant="card" count={3} />;
  }
  if (overview.isError && !overview.data) {
    return (
      <ErrorState
        onRetry={() => void overview.refetch()}
        message={t("shopAdmin.overview.error")}
        error={overview.error}
      />
    );
  }
  const data = overview.data;
  if (!data) {
    return null;
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("shopAdmin.overview.title")}
        actions={
          <Link href="/staff/bookstore/orders" className="inline-flex min-h-11 items-center text-action hover:underline">
            {t("shopAdmin.overview.viewOrders")}
          </Link>
        }
      />
      <p className="text-meta text-muted">{t("shopAdmin.overview.intro")}</p>
      <SalesCards overview={data} />
      <Link href="/staff/bookstore/offline-sales" className="inline-flex min-h-11 items-center justify-self-start text-action hover:underline">
        {t("shopAdmin.overview.offlineLink")}
      </Link>
      <div className="grid gap-4 lg:grid-cols-2">
        <NeedsAction overview={data} />
        <SalesBars overview={data} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <StockPanel overview={data} />
        <TopSellers overview={data} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <SearchMisses overview={data} />
        <Waiting overview={data} />
      </div>
    </div>
  );
}
