"use client";

import { useRouter } from "next/navigation";
import { useLocale } from "@/i18n/locale-context";
import { formatMoney, formatNumber } from "@/lib/format";
import { useStaffSets } from "@/lib/api/shop/admin-catalog";
import type { BookStatus, StaffSet } from "@/lib/api/shop/types";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pill, type PillTone } from "@/components/ui/pill";
import { Table, type Column } from "@/components/ui/table";
import { useShopCan } from "./shop-can";
import { StaffCover } from "./staff-file";

const STATUS_TONE: Record<BookStatus, PillTone> = { DRAFT: "muted", PUBLISHED: "ok", HIDDEN: "warn" };

/** Sets: the covers of their first books, the set price and the list total. A row opens the set. */
export function StaffSetsList() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const can = useShopCan();
  const sets = useStaffSets();
  const list = sets.data ?? [];

  const columns: Column<StaffSet>[] = [
    {
      key: "covers",
      header: <span className="sr-only">{t("shopCatalogAdmin.sets.colTitle")}</span>,
      width: "w-24",
      cell: (set) => (
        <span className="flex -space-x-3">
          {set.books.slice(0, 3).map((book) => (
            <span key={book.id} className="block w-8 shrink-0 ring-2 ring-card">
              <StaffCover path={book.coverUrl} title={book.title} />
            </span>
          ))}
        </span>
      ),
    },
    {
      key: "title",
      header: t("shopCatalogAdmin.sets.colTitle"),
      cell: (set) => (
        <span className="grid gap-0.5">
          <span className="font-semibold">{set.titleEn}</span>
          <span className="text-meta text-muted">{set.titleBn}</span>
        </span>
      ),
    },
    {
      key: "books",
      header: t("shopCatalogAdmin.sets.colBooks"),
      width: "w-24",
      align: "end",
      cell: (set) => <span className="tabular-nums">{formatNumber(set.books.length, locale)}</span>,
    },
    {
      key: "price",
      header: t("shopCatalogAdmin.sets.colPrice"),
      nowrap: true,
      cell: (set) => <span className="font-semibold tabular-nums">{formatMoney(set.price, locale)}</span>,
    },
    {
      key: "list",
      header: t("shopCatalogAdmin.sets.colListTotal"),
      nowrap: true,
      mobileHidden: true,
      cell: (set) => <span className="tabular-nums text-muted line-through">{formatMoney(set.listTotal, locale)}</span>,
    },
    {
      key: "status",
      header: t("shopCatalogAdmin.sets.colStatus"),
      width: "w-36",
      cell: (set) => <Pill tone={STATUS_TONE[set.status]}>{t(statusKey(set.status))}</Pill>,
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("shopCatalogAdmin.sets.title")}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopCatalogAdmin.sets.title") },
        ]}
        actions={can.edit ? <Button href="/staff/bookstore/sets/new">{t("shopCatalogAdmin.sets.add")}</Button> : null}
      />
      <p className="text-body text-muted">{t("shopCatalogAdmin.sets.lead")}</p>
      {sets.isError ? (
        <ErrorState error={sets.error} onRetry={() => void sets.refetch()} />
      ) : (
        <Table
          columns={columns}
          rows={list}
          rowKey={(set) => set.id}
          loading={sets.isPending}
          onRowClick={(set) => router.push(`/staff/bookstore/sets/${set.id}`)}
          empty={<EmptyState title={t("shopCatalogAdmin.sets.empty")} />}
        />
      )}
    </div>
  );
}

function statusKey(status: BookStatus): string {
  return status === "PUBLISHED"
    ? "shopCatalogAdmin.books.statusPublished"
    : status === "HIDDEN"
      ? "shopCatalogAdmin.books.statusHidden"
      : "shopCatalogAdmin.books.statusDraft";
}
