"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useLowStock, useStaffBooks, useStockAlerts, useStockMoves, type BookFilter } from "@/lib/api/shop/admin-catalog";
import type { AlertWaiting, StaffBookRow, StockMove } from "@/lib/api/shop/types";
import { AvailabilityLine } from "@/components/shop/kit/availability-line";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { Table, type Column } from "@/components/ui/table";
import { StockAdjustDialog } from "./stock-adjust-dialog";
import { useShopCan } from "./shop-can";

/** Staff lists are 50 a page (contracts section 1). */
const STAFF_PAGE = 50;

const REASON_KEY = {
  RECEIVED: "reasonReceived",
  DAMAGED: "reasonDamaged",
  CORRECTION: "reasonCorrection",
  ORDER: "reasonOrder",
  CANCEL: "reasonCancel",
  RETURN: "reasonReturn",
  START: "reasonStart",
} as const;

const FINDER: BookFilter = { q: "", category: "", status: "", stock: "", sale: false, page: 0 };

/**
 * Stock: the moves of one book (or of every book), the books running low, and the waiting lists. A book's stock is changed in
 * the stock dialog, which records a move; the moves are never edited. Both admins may change stock.
 */
export function StockPage() {
  const { t } = useLocale();
  const can = useShopCan();
  const [book, setBook] = useState<StaffBookRow | null>(null);
  const [page, setPage] = useState(0);
  const [adjusting, setAdjusting] = useState<StaffBookRow | null>(null);

  return (
    <div className="grid gap-8">
      <PageHeader
        title={t("shopCatalogAdmin.stock.title")}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopCatalogAdmin.stock.title") },
        ]}
      />
      <p className="text-body text-muted">{t("shopCatalogAdmin.stock.lead")}</p>

      <section aria-labelledby="stock-moves-title" className="grid gap-4">
        <h2 id="stock-moves-title" className="text-card-title font-extrabold text-text">
          {t("shopCatalogAdmin.stock.movesTitle")}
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
        />
        <MovesTable bookId={book?.id ?? ""} page={page} onPage={setPage} />
      </section>

      <section aria-labelledby="stock-low-title" className="grid gap-4">
        <h2 id="stock-low-title" className="text-card-title font-extrabold text-text">
          {t("shopCatalogAdmin.stock.lowTitle")}
        </h2>
        <p className="text-meta text-muted">{t("shopCatalogAdmin.stock.lowHint")}</p>
        <LowStockTable canAdjust={can.orders} onAdjust={setAdjusting} />
      </section>

      <section aria-labelledby="stock-alerts-title" className="grid gap-4">
        <h2 id="stock-alerts-title" className="text-card-title font-extrabold text-text">
          {t("shopCatalogAdmin.stock.alertsTitle")}
        </h2>
        <p className="text-meta text-muted">{t("shopCatalogAdmin.stock.alertsHint")}</p>
        <WaitingTable />
      </section>

      <StockAdjustDialog book={adjusting} onClose={() => setAdjusting(null)} />
    </div>
  );
}

/** Finds one book by title, writer or ISBN. Showing all books is the default. */
function BookFinder({
  picked,
  onPick,
  onClear,
}: {
  picked: StaffBookRow | null;
  onPick: (row: StaffBookRow) => void;
  onClear: () => void;
}) {
  const { t } = useLocale();
  const [search, setSearch] = useState("");
  const query = search.trim();
  const found = useStaffBooks({ ...FINDER, q: query });

  return (
    <div className="grid gap-3">
      <SearchInput value={search} onChange={setSearch} placeholder={t("shopCatalogAdmin.stock.pickBookSearch")} />
      {query ? (
        <ul className="grid gap-1" aria-label={t("shopCatalogAdmin.stock.pickBook")}>
          {(found.data?.items ?? []).map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(row);
                  setSearch("");
                }}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-3 py-2 text-left hover:bg-bg"
              >
                <span className="font-semibold">{row.title}</span>
                <span className="text-meta text-muted">{row.writers}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-label font-semibold">
          {picked ? t("shopCatalogAdmin.stock.movesFor", { title: picked.title }) : t("shopCatalogAdmin.stock.allBooks")}
        </p>
        {picked ? (
          <Button variant="ghost" onClick={onClear}>
            {t("shopCatalogAdmin.stock.showAll")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function MovesTable({ bookId, page, onPage }: { bookId: string; page: number; onPage: (page: number) => void }) {
  const { t, locale } = useLocale();
  const moves = useStockMoves(bookId, page);
  const rows = moves.data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((moves.data?.total ?? 0) / STAFF_PAGE));

  const columns: Column<StockMove>[] = [
    { key: "when", header: t("shopCatalogAdmin.stock.colWhen"), cell: (row) => <span className="tabular-nums">{formatDateTime(row.at, locale)}</span> },
    { key: "book", header: t("shopCatalogAdmin.stock.colBook"), cell: (row) => row.bookTitle },
    {
      key: "change",
      header: t("shopCatalogAdmin.stock.colChange"),
      width: "w-24",
      align: "end",
      cell: (row) => <span className="tabular-nums">{row.delta > 0 ? `+${formatNumber(row.delta, locale)}` : formatNumber(row.delta, locale)}</span>,
    },
    {
      key: "after",
      header: t("shopCatalogAdmin.stock.colLeft"),
      width: "w-28",
      align: "end",
      cell: (row) => <span className="tabular-nums">{formatNumber(row.after, locale)}</span>,
    },
    { key: "reason", header: t("shopCatalogAdmin.stock.colReason"), cell: (row) => t(`shopCatalogAdmin.stock.${REASON_KEY[row.reason]}`) },
    { key: "note", header: t("shopCatalogAdmin.stock.colNote"), cell: (row) => row.note || "—" },
    { key: "by", header: t("shopCatalogAdmin.stock.colBy"), cell: (row) => row.byName || "—" },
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
          empty={<EmptyState title={t("shopCatalogAdmin.stock.movesEmpty")} />}
        />
      )}
      <Pagination page={page} totalPages={totalPages} onPage={onPage} />
    </div>
  );
}

function LowStockTable({ canAdjust, onAdjust }: { canAdjust: boolean; onAdjust: (row: StaffBookRow) => void }) {
  const { t, locale } = useLocale();
  const low = useLowStock();
  const rows = low.data ?? [];

  const columns: Column<StaffBookRow>[] = [
    { key: "title", header: t("shopCatalogAdmin.books.colBook"), cell: (row) => <span className="font-semibold">{row.title}</span> },
    {
      key: "stock",
      header: t("shopCatalogAdmin.stock.colStock"),
      cell: (row) => (
        <span className="grid gap-0.5">
          <span className="tabular-nums">
            {row.stockQty == null
              ? t(row.manualInStock ? "shopCatalogAdmin.books.byHandIn" : "shopCatalogAdmin.books.byHandOut")
              : t("shopCatalogAdmin.books.counted", { count: formatNumber(row.stockQty, locale) })}
          </span>
          <AvailabilityLine availability={row.availability} stockLeft={row.stockQty} />
        </span>
      ),
    },
    {
      key: "lowAt",
      header: t("shopCatalogAdmin.stock.colLowAt"),
      width: "w-28",
      align: "end",
      cell: (row) => <span className="tabular-nums">{row.lowStockLevel == null ? "—" : formatNumber(row.lowStockLevel, locale)}</span>,
    },
    {
      key: "actions",
      header: <span className="sr-only">{t("shopCatalogAdmin.stock.adjust")}</span>,
      width: "w-36",
      align: "end",
      cell: (row) =>
        canAdjust ? (
          <Button size="sm" variant="ghost" onClick={() => onAdjust(row)}>
            {t("shopCatalogAdmin.stock.adjust")}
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
      empty={<EmptyState title={t("shopCatalogAdmin.stock.lowEmpty")} />}
    />
  );
}

function WaitingTable() {
  const { t, locale } = useLocale();
  const alerts = useStockAlerts();
  const rows = alerts.data ?? [];

  const columns: Column<AlertWaiting>[] = [
    { key: "title", header: t("shopCatalogAdmin.books.colBook"), cell: (row) => <span className="font-semibold">{row.title}</span> },
    {
      key: "waiting",
      header: t("shopCatalogAdmin.stock.colWaiting"),
      width: "w-40",
      align: "end",
      cell: (row) => <span className="tabular-nums">{t("shopCatalogAdmin.stock.waiting", { count: formatNumber(row.waiting, locale) })}</span>,
    },
    { key: "availability", header: t("shopCatalogAdmin.books.colStock"), cell: (row) => <AvailabilityLine availability={row.availability} /> },
  ];

  if (alerts.isError) return <ErrorState error={alerts.error} onRetry={() => void alerts.refetch()} />;
  return (
    <Table
      columns={columns}
      rows={rows}
      rowKey={(row) => row.bookId}
      loading={alerts.isPending}
      empty={<EmptyState title={t("shopCatalogAdmin.stock.alertsEmpty")} />}
    />
  );
}
