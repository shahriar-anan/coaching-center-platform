"use client";

import { useMemo, useState, type MouseEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import {
  exportBooksCsv,
  useBulkBooks,
  useDuplicateBook,
  useStaffBooks,
  useStaffTaxonomy,
  type BookFilter,
} from "@/lib/api/shop/admin-catalog";
import type { BookStatus, BulkInput, StaffBookRow, StaffCategory } from "@/lib/api/shop/types";
import { AvailabilityLine } from "@/components/shop/kit/availability-line";
import { PriceTag } from "@/components/shop/kit/price-tag";
import { titleOf } from "@/components/shop/kit/shop-text";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Pill, type PillTone } from "@/components/ui/pill";
import { RowMenu } from "@/components/ui/row-menu";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, type Column } from "@/components/ui/table";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { BOOK_PAGE_SIZE, hasBookFilter, readBookFilter, writeBookFilter } from "./books-filter";
import { StockAdjustDialog } from "./stock-adjust-dialog";
import { downloadBlob, StaffCover } from "./staff-file";
import { useShopCan, type ShopCan } from "./shop-can";

const STATUS_TONE: Record<BookStatus, PillTone> = { DRAFT: "muted", PUBLISHED: "ok", HIDDEN: "warn" };

const stopRowClick = (event: MouseEvent) => event.stopPropagation();

/** A checkbox with a 44 px tap target. Clicks stay on the box, so the row does not open. */
function PickBox({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="inline-flex size-11 cursor-pointer items-center justify-center" onClick={stopRowClick}>
      <input type="checkbox" aria-label={label} checked={checked} onChange={onChange} className="size-5 accent-accent" />
    </label>
  );
}

/**
 * The staff book list: filters in the address, selection and bulk actions by permission, a row menu, CSV export and import.
 * A row opens the editor. The stock button opens the stock dialog.
 */
export function StaffBooksList() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const pathname = usePathname() ?? "/staff/bookstore/books";
  const searchParams = useSearchParams();
  const can = useShopCan();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const filter = useMemo(() => readBookFilter(searchParams ?? new URLSearchParams()), [searchParams]);
  const books = useStaffBooks(filter);
  const categories = useStaffTaxonomy("categories");
  const duplicate = useDuplicateBook();
  const [selected, setSelected] = useState<string[]>([]);
  const [adjusting, setAdjusting] = useState<StaffBookRow | null>(null);
  const [exporting, setExporting] = useState(false);

  const list = books.data?.items ?? [];
  const total = books.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / BOOK_PAGE_SIZE));
  const categoryList = categories.data ?? [];
  const allOnPage = list.length > 0 && list.every((row) => selected.includes(row.id));

  /** Changing a filter starts again at the first page; the address keeps the rest. */
  function change(patch: Partial<BookFilter>) {
    const next: BookFilter = { ...filter, ...patch, page: "page" in patch ? (patch.page ?? 0) : 0 };
    setSelected([]);
    const query = writeBookFilter(next).toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  async function exportCsv() {
    setExporting(true);
    try {
      const file = await exportBooksCsv();
      downloadBlob(file.blob, file.fileName ?? "books.csv");
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    } finally {
      setExporting(false);
    }
  }

  async function copy(book: StaffBookRow) {
    try {
      const made = await duplicate.mutateAsync(book.id);
      toast({ title: t("shopCatalogAdmin.books.duplicated"), tone: "ok" });
      router.push(`/staff/bookstore/books/${made.id}`);
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  const columns: Column<StaffBookRow>[] = [
    {
      key: "pick",
      header: (
        <PickBox
          label={t("shopCatalogAdmin.books.selectAll")}
          checked={allOnPage}
          onChange={() => setSelected(allOnPage ? [] : list.map((row) => row.id))}
        />
      ),
      width: "w-12",
      cell: (row) => (
        <PickBox
          label={t("shopCatalogAdmin.books.selectRow", { title: row.title })}
          checked={selected.includes(row.id)}
          onChange={() => toggle(row.id)}
        />
      ),
    },
    {
      key: "book",
      header: t("shopCatalogAdmin.books.colBook"),
      cell: (row) => (
        <span className="flex min-w-0 items-center gap-3">
          <span className="block w-11 shrink-0">
            <StaffCover path={row.coverUrl} title={row.title} />
          </span>
          <span className="grid min-w-0 gap-0.5">
            <span className="line-clamp-2 font-semibold">{row.title}</span>
            {row.writers ? <span className="line-clamp-1 text-meta text-muted">{row.writers}</span> : null}
          </span>
        </span>
      ),
    },
    {
      key: "category",
      header: t("shopCatalogAdmin.books.colCategory"),
      mobileHidden: true,
      cell: (row) => {
        const found = categoryList.find((item) => item.id === row.categoryId);
        return found ? titleOf(found, locale) : <span className="text-muted">{t("shopCatalogAdmin.books.noCategory")}</span>;
      },
    },
    {
      key: "price",
      header: t("shopCatalogAdmin.books.colPrice"),
      cell: (row) => <PriceTag price={row.price} />,
    },
    {
      key: "stock",
      header: t("shopCatalogAdmin.books.colStock"),
      cell: (row) => (
        <span className="grid gap-1">
          {row.stockQty == null ? (
            <span className="text-meta text-muted">
              {t(row.manualInStock ? "shopCatalogAdmin.books.byHandIn" : "shopCatalogAdmin.books.byHandOut")}
            </span>
          ) : (
            <span className="tabular-nums">{t("shopCatalogAdmin.books.counted", { count: formatNumber(row.stockQty, locale) })}</span>
          )}
          <AvailabilityLine availability={row.availability} stockLeft={row.stockQty} />
          {can.orders ? (
            <span onClick={stopRowClick}>
              <Button size="sm" variant="ghost" onClick={() => setAdjusting(row)}>
                {t("shopCatalogAdmin.books.adjustStock")}
              </Button>
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: "status",
      header: t("shopCatalogAdmin.books.colStatus"),
      width: "w-36",
      cell: (row) => <Pill tone={STATUS_TONE[row.status]}>{statusLabel(row.status)}</Pill>,
    },
    {
      key: "sold",
      header: t("shopCatalogAdmin.books.colSold"),
      width: "w-28",
      align: "end",
      mobileHidden: true,
      cell: (row) => <span className="tabular-nums">{formatNumber(row.sold30, locale)}</span>,
    },
    {
      key: "menu",
      header: <span className="sr-only">{t("shopCatalogAdmin.books.openBook")}</span>,
      width: "w-16",
      align: "end",
      cell: (row) => (
        <span onClick={stopRowClick}>
          <RowMenu
            label={t("shopCatalogAdmin.books.openBook")}
            items={[
              { label: t("shopCatalogAdmin.books.openBook"), href: `/staff/bookstore/books/${row.id}` },
              { label: t("shopCatalogAdmin.books.duplicate"), onClick: () => void copy(row), disabled: !can.edit },
              { label: t("shopCatalogAdmin.books.adjustStock"), onClick: () => setAdjusting(row), disabled: !can.orders },
            ]}
          />
        </span>
      ),
    },
  ];

  function statusLabel(value: BookStatus): string {
    return t(
      value === "PUBLISHED"
        ? "shopCatalogAdmin.books.statusPublished"
        : value === "HIDDEN"
          ? "shopCatalogAdmin.books.statusHidden"
          : "shopCatalogAdmin.books.statusDraft",
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("shopCatalogAdmin.books.title")}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopCatalogAdmin.books.title") },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            {can.edit ? (
              <Button variant="ghost" loading={exporting} onClick={() => void exportCsv()}>
                {t("shopCatalogAdmin.books.exportCsv")}
              </Button>
            ) : null}
            {can.edit ? (
              <Button variant="secondary" href="/staff/bookstore/books/import">
                {t("shopCatalogAdmin.books.importCsv")}
              </Button>
            ) : null}
            {can.edit ? <Button href="/staff/bookstore/books/new">{t("shopCatalogAdmin.books.add")}</Button> : null}
          </div>
        }
      />
      <p className="text-body text-muted">{t("shopCatalogAdmin.books.lead")}</p>

      <div className="grid gap-3">
        <SearchInput
          value={filter.q}
          onChange={(q) => change({ q })}
          placeholder={t("shopCatalogAdmin.books.search")}
        />
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t("shopCatalogAdmin.books.filterCategory")}>
            <Select value={filter.category} onChange={(event) => change({ category: event.target.value })}>
              <option value="">{t("shopCatalogAdmin.books.allCategories")}</option>
              {categoryList.map((item) => (
                <option key={item.id} value={item.id}>
                  {titleOf(item, locale)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("shopCatalogAdmin.books.filterStock")}>
            <Select
              value={filter.stock}
              onChange={(event) => change({ stock: event.target.value as BookFilter["stock"] })}
            >
              <option value="">{t("shopCatalogAdmin.books.stockAny")}</option>
              <option value="LOW">{t("shopCatalogAdmin.books.stockLow")}</option>
              <option value="OUT">{t("shopCatalogAdmin.books.stockOut")}</option>
              <option value="COUNTED">{t("shopCatalogAdmin.books.stockCounted")}</option>
              <option value="MANUAL">{t("shopCatalogAdmin.books.stockManual")}</option>
            </Select>
          </Field>
          <Switch
            checked={filter.sale}
            onCheckedChange={(sale) => change({ sale })}
            label={t("shopCatalogAdmin.books.onSaleOnly")}
            showLabel
          />
        </div>
        <SegmentedControl
          ariaLabel={t("shopCatalogAdmin.books.filterStatus")}
          value={filter.status || "ALL"}
          onChange={(value) => change({ status: value === "ALL" ? "" : (value as BookStatus) })}
          options={[
            { value: "ALL", label: t("shopCatalogAdmin.books.statusAll") },
            { value: "DRAFT", label: t("shopCatalogAdmin.books.statusDraft") },
            { value: "PUBLISHED", label: t("shopCatalogAdmin.books.statusPublished") },
            { value: "HIDDEN", label: t("shopCatalogAdmin.books.statusHidden") },
          ]}
        />
      </div>

      {selected.length > 0 ? (
        <BulkBar
          ids={selected}
          can={can}
          categories={categoryList}
          onDone={() => setSelected([])}
        />
      ) : null}

      {books.isError ? (
        <ErrorState error={books.error} onRetry={() => void books.refetch()} />
      ) : (
        <Table
          columns={columns}
          rows={list}
          rowKey={(row) => row.id}
          loading={books.isPending}
          onRowClick={(row) => router.push(`/staff/bookstore/books/${row.id}`)}
          empty={<EmptyState title={t(hasBookFilter(filter) ? "shopCatalogAdmin.books.empty" : "shopCatalogAdmin.books.emptyAll")} />}
        />
      )}
      <Pagination page={filter.page} totalPages={pages} onPage={(page) => change({ page })} />

      <StockAdjustDialog book={adjusting} onClose={() => setAdjusting(null)} />
    </div>
  );
}

/**
 * Bulk actions on the picked books. Each button shows only when the staff member may use it: publish and hide for the Master
 * Admin, the category for both admins, and the sale for the Master Admin.
 */
function BulkBar({
  ids,
  can,
  categories,
  onDone,
}: {
  ids: string[];
  can: ShopCan;
  categories: StaffCategory[];
  onDone: () => void;
}) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const bulk = useBulkBooks();
  const [categoryId, setCategoryId] = useState("");
  const [percent, setPercent] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [saleError, setSaleError] = useState<string | null>(null);

  async function run(input: BulkInput) {
    try {
      const result = await bulk.mutateAsync(input);
      toast({ title: t("shopCatalogAdmin.books.bulkDone", { count: formatNumber(result.changed, locale) }), tone: "ok" });
      onDone();
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  function applySale() {
    const value = Number(percent);
    if (!percent.trim() || !Number.isInteger(value) || value < 1 || value > 90) {
      setSaleError(t("shopCatalogAdmin.books.salePercentRange"));
      return;
    }
    setSaleError(null);
    void run({ ids, action: "SALE_PERCENT", percent: value, startsAt: startsAt || null, endsAt: endsAt || null });
  }

  return (
    <section
      aria-label={t("shopCatalogAdmin.books.selected", { count: formatNumber(ids.length, locale) })}
      className="grid gap-3 rounded-card border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-label font-semibold tabular-nums">
          {t("shopCatalogAdmin.books.selected", { count: formatNumber(ids.length, locale) })}
        </p>
        <Button size="sm" variant="ghost" onClick={onDone}>
          {t("shopCatalogAdmin.books.clearSelection")}
        </Button>
      </div>
      {can.publish ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" loading={bulk.isPending} onClick={() => void run({ ids, action: "PUBLISH" })}>
            {t("shopCatalogAdmin.books.bulkPublish")}
          </Button>
          <Button size="sm" variant="secondary" loading={bulk.isPending} onClick={() => void run({ ids, action: "HIDE" })}>
            {t("shopCatalogAdmin.books.bulkHide")}
          </Button>
        </div>
      ) : null}
      {can.edit ? (
        <div className="flex flex-wrap items-end gap-2">
          <Field label={t("shopCatalogAdmin.books.bulkCategory")}>
            <Select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              <option value="">{t("shopCatalogAdmin.books.bulkCategoryPick")}</option>
              {categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {titleOf(item, locale)}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            size="sm"
            variant="secondary"
            disabled={!categoryId}
            loading={bulk.isPending}
            onClick={() => void run({ ids, action: "CATEGORY", categoryId })}
          >
            {t("shopCatalogAdmin.books.bulkApply")}
          </Button>
        </div>
      ) : null}
      {can.money ? (
        <div className="flex flex-wrap items-end gap-2">
          <Field label={t("shopCatalogAdmin.books.bulkSalePercent")} error={saleError ?? undefined}>
            <NumberInput
              min={1}
              max={90}
              step={1}
              value={percent}
              onChange={(event) => setPercent(event.target.value)}
              invalid={Boolean(saleError)}
              className="w-28"
            />
          </Field>
          <Field label={t("shopCatalogAdmin.books.bulkSaleStart")}>
            <TextInput type="date" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
          </Field>
          <Field label={t("shopCatalogAdmin.books.bulkSaleEnd")}>
            <TextInput type="date" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} />
          </Field>
          <Button size="sm" variant="secondary" loading={bulk.isPending} onClick={applySale}>
            {t("shopCatalogAdmin.books.bulkSale")}
          </Button>
          <Button size="sm" variant="ghost" loading={bulk.isPending} onClick={() => void run({ ids, action: "CLEAR_SALE" })}>
            {t("shopCatalogAdmin.books.bulkClearSale")}
          </Button>
        </div>
      ) : (
        <p className="text-meta text-muted">{t("shopCatalogAdmin.books.bulkMasterNote")}</p>
      )}
    </section>
  );
}
