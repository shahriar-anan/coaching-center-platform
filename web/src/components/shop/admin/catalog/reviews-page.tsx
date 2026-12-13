"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import { useReviewAction, useStaffReviews, type ReviewAction } from "@/lib/api/shop/admin-catalog";
import type { StaffBookRow, StaffReview } from "@/lib/api/shop/types";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Pill } from "@/components/ui/pill";
import { RowMenu, type RowMenuItem } from "@/components/ui/row-menu";
import { Stars } from "@/components/ui/stars";
import { Table, type Column } from "@/components/ui/table";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { BookFinder } from "./book-finder";
import { useShopCan } from "./shop-can";

/** Staff lists are 50 a page (contracts section 1). */
const STAFF_PAGE = 50;

type Status = "PENDING" | "APPROVED" | "HIDDEN";

const TABS: { value: Status; label: string; empty: string }[] = [
  { value: "PENDING", label: "shopCatalogAdmin.reviews.tabWaiting", empty: "shopCatalogAdmin.reviews.emptyWaiting" },
  { value: "APPROVED", label: "shopCatalogAdmin.reviews.tabPublished", empty: "shopCatalogAdmin.reviews.emptyPublished" },
  { value: "HIDDEN", label: "shopCatalogAdmin.reviews.tabHidden", empty: "shopCatalogAdmin.reviews.emptyHidden" },
];

/**
 * Reviews by status, with a book filter. Approving and hiding are for both admins; featuring a review puts it on the book page;
 * deleting a review is for the Master Admin only. The server checks each call.
 */
export function StaffReviewsPage() {
  const { t, locale } = useLocale();
  const can = useShopCan();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const [status, setStatus] = useState<Status>("PENDING");
  const [book, setBook] = useState<StaffBookRow | null>(null);
  const [page, setPage] = useState(0);
  const [deleting, setDeleting] = useState<StaffReview | null>(null);
  const reviews = useStaffReviews({ status, bookId: book?.id ?? "", page });
  const act = useReviewAction();
  const rows = reviews.data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((reviews.data?.total ?? 0) / STAFF_PAGE));

  function changeStatus(next: Status) {
    setStatus(next);
    setPage(0);
  }

  async function run(input: ReviewAction) {
    try {
      await act.mutateAsync(input);
      toast({ title: t("shopCatalogAdmin.common.saved"), tone: "ok" });
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  /** The row's menu: only the actions that apply to its status, and delete for the Master Admin. */
  function menuFor(row: StaffReview): RowMenuItem[] {
    const items: RowMenuItem[] = [];
    if (can.edit && row.status !== "APPROVED") {
      items.push({ label: t("shopCatalogAdmin.reviews.approve"), onClick: () => void run({ id: row.id, action: "approve" }) });
    }
    if (can.edit && row.status !== "HIDDEN") {
      items.push({ label: t("shopCatalogAdmin.common.hide"), onClick: () => void run({ id: row.id, action: "hide" }) });
    }
    if (can.edit && row.status === "APPROVED") {
      items.push({
        label: t(row.featured ? "shopCatalogAdmin.reviews.unfeature" : "shopCatalogAdmin.reviews.feature"),
        onClick: () => void run({ id: row.id, action: "feature", featured: !row.featured }),
      });
    }
    if (can.publish) {
      items.push({ label: t("shopCatalogAdmin.common.delete"), tone: "danger", onClick: () => setDeleting(row) });
    }
    return items;
  }

  const columns: Column<StaffReview>[] = [
    { key: "book", header: t("shopCatalogAdmin.reviews.colBook"), cell: (row) => <span className="font-semibold">{row.bookTitle}</span> },
    {
      key: "rating",
      header: t("shopCatalogAdmin.reviews.colRating"),
      width: "w-32",
      cell: (row) => <Stars value={row.rating} label={t("shopCatalogAdmin.reviews.stars", { count: formatNumber(row.rating, locale) })} />,
    },
    {
      key: "review",
      header: t("shopCatalogAdmin.reviews.colReview"),
      cell: (row) => (
        <span className="grid gap-1">
          {row.featured ? <Pill tone="accent">{t("shopCatalogAdmin.reviews.featured")}</Pill> : null}
          {row.body ? <span className="line-clamp-2 text-meta">{row.body}</span> : <span className="text-meta text-muted">{t("shopCatalogAdmin.reviews.noText")}</span>}
        </span>
      ),
    },
    { key: "author", header: t("shopCatalogAdmin.reviews.colAuthor"), width: "w-40", cell: (row) => row.authorName },
    { key: "when", header: t("shopCatalogAdmin.reviews.colWhen"), width: "w-44", cell: (row) => <span className="tabular-nums">{formatDateTime(row.createdAt, locale)}</span> },
    {
      key: "menu",
      header: <span className="sr-only">{t("shopCatalogAdmin.reviews.menu")}</span>,
      width: "w-16",
      align: "end",
      cell: (row) => {
        const items = menuFor(row);
        return items.length > 0 ? <RowMenu label={t("shopCatalogAdmin.reviews.menu")} items={items} /> : null;
      },
    },
  ];

  const tabs: TabItem[] = TABS.map((tab) => ({ value: tab.value, label: t(tab.label) }));
  const currentEmpty = TABS.find((tab) => tab.value === status)?.empty ?? TABS[0].empty;

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("shopCatalogAdmin.reviews.title")}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopCatalogAdmin.reviews.title") },
        ]}
      />
      <p className="text-body text-muted">{t("shopCatalogAdmin.reviews.lead")}</p>

      <Tabs tabs={tabs} value={status} onChange={(next) => changeStatus(next as Status)} ariaLabel={t("shopCatalogAdmin.reviews.title")} variant="pill" />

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
        caption={book ? t("shopCatalogAdmin.reviews.captionOf", { title: book.title }) : t("shopCatalogAdmin.reviews.allBooks")}
        clearLabel={t("shopCatalogAdmin.reviews.showAll")}
      />

      {reviews.isError ? (
        <ErrorState error={reviews.error} onRetry={() => void reviews.refetch()} />
      ) : (
        <Table
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          loading={reviews.isPending}
          empty={<EmptyState title={t(currentEmpty)} />}
        />
      )}
      <Pagination page={page} totalPages={totalPages} onPage={setPage} />

      {deleting ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDeleting(null);
          }}
          title={t("shopCatalogAdmin.reviews.deleteTitle")}
          body={t("shopCatalogAdmin.reviews.deleteBody")}
          confirmLabel={t("shopCatalogAdmin.common.delete")}
          tone="danger"
          onConfirm={async () => {
            try {
              await act.mutateAsync({ id: deleting.id, action: "delete" });
              toast({ title: t("shopCatalogAdmin.common.deleted"), tone: "ok" });
            } catch (error) {
              throw new Error(errorText(error));
            }
          }}
        />
      ) : null}
    </div>
  );
}
