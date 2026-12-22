"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "@/i18n/locale-context";
import { formatDateTime, formatNumber } from "@/lib/format";
import {
  useLowStock,
  useStaffBooks,
  useStockAlerts,
  useStockMoves,
  type BookFilter,
} from "@/lib/api/shop/admin-catalog";
import type { AlertWaiting, StaffBookRow, StockMove } from "@/lib/api/shop/types";
import { AvailabilityLine } from "@/components/shop/kit/availability-line";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Table, type Column } from "@/components/ui/table";
import { BookFinder } from "./book-finder";
import { BOOK_PAGE_SIZE, readBookFilter, writeBookFilter } from "./books-filter";
import { StockAdjustDialog } from "./stock-adjust-dialog";
import { useShopCan } from "./shop-can";

/** Staff lists are 50 a page (contracts section 1). */
const STAFF_PAGE = 50;

const STOCK_FILTERS = ["ALL", "LOW", "OUT", "COUNTED", "MANUAL"] as const;

/** Every stock reason the history can show (StockMove.reason). */
const REASONS: StockMove["reason"][] = [
  "RECEIVED",
  "DAMAGED",
  "CORRECTION",
  "LOST",
  "ORDER",
  "CANCEL",
  "RETURN",
  "START",
  "OFFLINE_SALE",
  "OFFLINE_VOID",
  "OFFLINE_RETURN",
  "SALE_DELETED",
  "ORDER_DELETED",
];

/** The stock dialog's book and the change already set in it (−1 or +1 from a row's buttons). */
type Adjusting = { book: StaffBookRow; delta?: number };

/**
 * The stock screen: every book with its stock (filters and search in the address, so the sidebar's Low and Out links open it
 * filtered), the history of changes, the books running low and the waiting lists. A change is made in the stock dialog and always
 * recorded as a move.
 */
export function StockPage() {
  const { t } = useLocale();
  const can = useShopCan();
  const [book, setBook] = useState<StaffBookRow | null>(null);
  const [page, setPage] = useState(0);
  const [adjusting, setAdjusting] = useState<Adjusting | null>(null);

  return (
    <div className="grid gap-8">
      <PageHeader
        title={t("shopStock.title")}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopStock.title") },
        ]}
        actions={can.edit ? <Button href="/staff/bookstore/books/new">{t("shopStock.newBook")}</Button> : null}
      />
      <p className="text-body text-muted">{t("shopStock.lead")}</p>

      <AllBooks canAdjust={can.orders} onAdjust={(next) => setAdjusting(next)} />

      <section aria-labelledby="stock-moves-title" className="grid gap-4">
        <h2 id="stock-moves-title" className="text-card-title font-extrabold text-text">
          {t("shopStock.historyTitle")}
        </h2>
        <BookFinder
          picked={book}
          onPick={(row) => {
            setBook(row);
            setPage(0);
          }}
          onClear={() => {
            setBook(null);
            setPage(0);
          }}
          caption={book ? t("shopStock.historyFor", { title: book.title }) : t("shopStock.historyAll")}
          clearLabel={t("shopStock.showAll")}
        />
        <MovesTable bookId={book?.id ?? ""} page={page} onPage={setPage} />
      </section>

      <section aria-labelledby="stock-low-title" className="grid gap-4">
        <h2 id="stock-low-title" className="text-card-title font-extrabold text-text">
          {t("shopStock.lowTitle")}
        </h2>
        <p className="text-meta text-muted">{t("shopStock.lowHint")}</p>
        <LowStockTable canAdjust={can.orders} onAdjust={(next) => setAdjusting(next)} />
      </section>

      <section aria-labelledby="stock-alerts-title" className="grid gap-4">
        <h2 id="stock-alerts-title" className="text-card-title font-extrabold text-text">
          {t("shopStock.alertsTitle")}
        </h2>
        <p className="text-meta text-muted">{t("shopStock.alertsHint")}</p>
        <WaitingTable />
      </section>

      <StockAdjustDialog
        book={adjusting?.book ?? null}
        initialDelta={adjusting?.delta}
        onClose={() => setAdjusting(null)}
      />
    </div>
  );
}

/** The stock column of one book: its count, or the by-hand state of an uncounted book. */
function StockCell({ row }: { row: StaffBookRow }) {
  const { t, locale } = useLocale();
  return (
    <span className="grid gap-1">
      {row.stockQty == null ? (
        <span className="text-meta text-muted">{t(row.manualInStock ? "shopStock.byHandIn" : "shopStock.byHandOut")}</span>
      ) : (
        <span className="tabular-nums">{t("shopStock.counted", { count: formatNumber(row.stockQty, locale) })}</span>
      )}
      <AvailabilityLine availability={row.availability} stockLeft={row.stockQty} />
    </span>
  );
}

/**
 * Every book with its stock. The filter chips and the search live in the address (`?stock=`, `?q=`, `?page=`), so the sidebar's
 * Low and Out links open the list filtered. A counted book gets − and + (the dialog opens with −1 or +1) and Change Stock; an
 * uncounted book gets the by-hand stock buttons from the dialog.
 */
function AllBooks({ canAdjust, onAdjust }: { canAdjust: boolean; onAdjust: (next: Adjusting) => void }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const pathname = usePathname() ?? "/staff/bookstore/stock";
  const searchParams = useSearchParams();
  const filter = useMemo<BookFilter>(() => {
    const read = readBookFilter(searchParams ?? new URLSearchParams());
    return { ...read, category: "", status: "", sale: false };
  }, [searchParams]);
  const books = useStaffBooks(filter);
  const list = books.data?.items ?? [];
  const pages = Math.max(1, Math.ceil((books.data?.total ?? 0) / BOOK_PAGE_SIZE));

  /** Changing a filter starts again at the first page; the address keeps the rest. */
  function change(patch: Partial<BookFilter>) {
    const next: BookFilter = { ...filter, ...patch, page: "page" in patch ? (patch.page ?? 0) : 0 };
    const query = writeBookFilter(next).toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }

  const columns: Column<StaffBookRow>[] = [
    {
      key: "book",
      header: t("shopStock.colBook"),
      cell: (row) => (
        <span className="grid min-w-0 gap-0.5">
          <span className="font-semibold">{row.title}</span>
          {row.writers ? <span className="line-clamp-1 text-meta text-muted">{row.writers}</span> : null}
        </span>
      ),
    },
    { key: "stock", header: t("shopStock.colStock"), cell: (row) => <StockCell row={row} /> },
    {
      key: "lowAt",
      header: t("shopStock.colLowAt"),
      width: "w-28",
      align: "end",
      cell: (row) => <span className="tabular-nums">{row.lowStockLevel == null ? "—" : formatNumber(row.lowStockLevel, locale)}</span>,
    },
    {
      key: "actions",
      header: <span className="sr-only">{t("shopStock.colActions")}</span>,
      align: "end",
      cell: (row) =>
        !canAdjust ? null : row.stockQty == null ? (
          <Button size="sm" variant="secondary" onClick={() => onAdjust({ book: row })}>
            {t("shopStock.markStock")}
          </Button>
        ) : (
          <span className="flex flex-wrap justify-end gap-2">
            <Button
              size="sm"
              variant="secondary"
              aria-label={t("shopStock.decrease")}
              className="min-h-11 min-w-11"
              onClick={() => onAdjust({ book: row, delta: -1 })}
            >
              −
            </Button>
            <Button
              size="sm"
              variant="secondary"
              aria-label={t("shopStock.increase")}
              className="min-h-11 min-w-11"
              onClick={() => onAdjust({ book: row, delta: 1 })}
            >
              +
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onAdjust({ book: row })}>
              {t("shopStock.changeStock")}
            </Button>
          </span>
        ),
    },
  ];

  return (
    <section aria-labelledby="stock-all-title" className="grid gap-4">
      <h2 id="stock-all-title" className="text-card-title font-extrabold text-text">
        {t("shopStock.allBooks")}
      </h2>
      <SearchInput value={filter.q} onChange={(q) => change({ q })} placeholder={t("shopStock.search")} />
      <SegmentedControl
        ariaLabel={t("shopStock.filter.label")}
        value={filter.stock || "ALL"}
        onChange={(value) => change({ stock: value === "ALL" ? "" : (value as BookFilter["stock"]) })}
        options={STOCK_FILTERS.map((value) => ({ value, label: t(`shopStock.filter.${value}`) }))}
      />
      {books.isError ? (
        <ErrorState error={books.error} onRetry={() => void books.refetch()} />
      ) : (
        <Table
          columns={columns}
          rows={list}
          rowKey={(row) => row.id}
          loading={books.isPending}
          empty={<EmptyState title={t("shopStock.empty")} />}
        />
      )}
      <Pagination page={filter.page} totalPages={pages} onPage={(page) => change({ page })} />
    </section>
  );
}

function MovesTable({ bookId, page, onPage }: { bookId: string; page: number; onPage: (page: number) => void }) {
  const { t, locale } = useLocale();
  const moves = useStockMoves(bookId, page);
  const rows = moves.data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((moves.data?.total ?? 0) / STAFF_PAGE));

  const columns: Column<StockMove>[] = [
    { key: "when", header: t("shopStock.colWhen"), cell: (row) => <span className="tabular-nums">{formatDateTime(row.at, locale)}</span> },
    { key: "book", header: t("shopStock.colMoveBook"), cell: (row) => row.bookTitle },
    {
      key: "change",
      header: t("shopStock.colChange"),
      width: "w-24",
      align: "end",
      cell: (row) => <span className="tabular-nums">{row.delta > 0 ? `+${formatNumber(row.delta, locale)}` : formatNumber(row.delta, locale)}</span>,
    },
    {
      key: "after",
      header: t("shopStock.colLeft"),
      width: "w-28",
      align: "end",
      cell: (row) => <span className="tabular-nums">{formatNumber(row.after, locale)}</span>,
    },
    {
      key: "reason",
      header: t("shopStock.colReason"),
      cell: (row) => (
        <span className="grid gap-1">
          <span>{REASONS.includes(row.reason) ? t(`shopStock.reason.${row.reason}`) : row.reason}</span>
          {row.offlineSaleCode && row.offlineSaleId ? (
            <Link href={`/staff/bookstore/offline-sales/${row.offlineSaleId}`} className="text-meta text-action hover:underline">
              {row.offlineSaleCode}
            </Link>
          ) : null}
          {row.orderNo ? <span className="text-meta text-muted">{row.orderNo}</span> : null}
        </span>
      ),
    },
    { key: "note", header: t("shopStock.colNote"), cell: (row) => row.note || "—" },
    { key: "by", header: t("shopStock.colBy"), cell: (row) => row.byName || "—" },
  ];

  return (
    <div className="grid gap-4">
      {moves.isError ? (
        <ErrorState error={moves.error} onRetry={() => void moves.refetch()} />
      ) : (
        <Table
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          loading={moves.isPending}
          empty={<EmptyState title={t("shopStock.historyEmpty")} />}
        />
      )}
      <Pagination page={page} totalPages={totalPages} onPage={onPage} />
    </div>
  );
}

function LowStockTable({ canAdjust, onAdjust }: { canAdjust: boolean; onAdjust: (next: Adjusting) => void }) {
  const { t, locale } = useLocale();
  const low = useLowStock();
  const rows = low.data ?? [];

  const columns: Column<StaffBookRow>[] = [
    { key: "title", header: t("shopStock.colBook"), cell: (row) => <span className="font-semibold">{row.title}</span> },
    { key: "stock", header: t("shopStock.colStock"), cell: (row) => <StockCell row={row} /> },
    {
      key: "lowAt",
      header: t("shopStock.colLowAt"),
      width: "w-28",
      align: "end",
      cell: (row) => <span className="tabular-nums">{row.lowStockLevel == null ? "—" : formatNumber(row.lowStockLevel, locale)}</span>,
    },
    {
      key: "actions",
      header: <span className="sr-only">{t("shopStock.changeStock")}</span>,
      width: "w-36",
      align: "end",
      cell: (row) =>
        canAdjust ? (
          <Button size="sm" variant="ghost" onClick={() => onAdjust({ book: row })}>
            {t(row.stockQty == null ? "shopStock.markStock" : "shopStock.changeStock")}
          </Button>
        ) : null,
    },
  ];

  if (low.isError) return <ErrorState error={low.error} onRetry={() => void low.refetch()} />;
  return (
    <Table
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      loading={low.isPending}
      empty={<EmptyState title={t("shopStock.lowEmpty")} />}
    />
  );
}

function WaitingTable() {
  const { t, locale } = useLocale();
  const alerts = useStockAlerts();
  const rows = alerts.data ?? [];

  const columns: Column<AlertWaiting>[] = [
    { key: "title", header: t("shopStock.colBook"), cell: (row) => <span className="font-semibold">{row.title}</span> },
    {
      key: "waiting",
      header: t("shopStock.colWaiting"),
      width: "w-40",
      align: "end",
      cell: (row) => <span className="tabular-nums">{t("shopStock.waiting", { count: formatNumber(row.waiting, locale) })}</span>,
    },
    { key: "availability", header: t("shopStock.colStock"), cell: (row) => <AvailabilityLine availability={row.availability} /> },
  ];

  if (alerts.isError) return <ErrorState error={alerts.error} onRetry={() => void alerts.refetch()} />;
  return (
    <Table
      columns={columns}
      rows={rows}
      rowKey={(row) => row.bookId}
      loading={alerts.isPending}
      empty={<EmptyState title={t("shopStock.alertsEmpty")} />}
    />
  );
}
