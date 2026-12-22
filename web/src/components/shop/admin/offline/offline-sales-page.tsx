"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import {
  offlineCsvPath,
  PAYMENT_METHODS,
  useOfflineSales,
  useOfflineStaff,
  type OfflineFilter,
  type OfflineSaleRow,
} from "@/lib/api/shop/admin-offline";
import { downloadStaffFile } from "@/components/shop/admin/orders/staff-files";
import { methodKey } from "./offline-text";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Pill } from "@/components/ui/pill";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { Table, type Column } from "@/components/ui/table";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";

const PAGE_SIZE = 50;

/** The offline sales list: filters, totals for the filtered sales, CSV export. */
export function OfflineSalesPage() {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const [filter, setFilter] = useState<OfflineFilter>({ status: "ALL", method: "", staff: "", q: "", from: "", to: "" });
  const [page, setPage] = useState(0);
  const list = useOfflineSales(filter, page);
  const staff = useOfflineStaff();
  const data = list.data;
  const items = data?.items ?? [];
  const totals = data?.totals;

  /** Any filter change goes back to the first page. */
  function update(patch: Partial<OfflineFilter>) {
    setFilter((current) => ({ ...current, ...patch }));
    setPage(0);
  }

  async function exportCsv() {
    try {
      await downloadStaffFile(offlineCsvPath(filter), "offline-sales.csv");
    } catch {
      toast({ title: t("shopOffline.exportFailed"), tone: "danger" });
    }
  }

  const columns: Column<OfflineSaleRow>[] = [
    {
      key: "sale",
      header: t("shopOffline.col.sale"),
      nowrap: true,
      cell: (row) => (
        <Link href={`/staff/bookstore/offline-sales/${row.id}`} className="font-semibold text-text-accent hover:underline">
          {row.saleCode}
        </Link>
      ),
    },
    { key: "date", header: t("shopOffline.col.date"), nowrap: true, cell: (row) => formatDate(row.soldOn, locale) },
    { key: "buyer", header: t("shopOffline.col.buyer"), cell: (row) => row.buyerName || "—" },
    { key: "method", header: t("shopOffline.method.label"), cell: (row) => t(methodKey(row.paymentMethod)) },
    {
      key: "copies",
      header: t("shopOffline.col.copies"),
      align: "end",
      cell: (row) => <span className="tabular-nums">{formatNumber(row.itemCount, locale)}</span>,
    },
    {
      key: "total",
      header: t("shopOffline.col.total"),
      align: "end",
      nowrap: true,
      cell: (row) => <span className="tabular-nums">{formatMoney(row.total, locale) ?? "—"}</span>,
    },
    { key: "staff", header: t("shopOffline.staff"), cell: (row) => row.createdByName ?? "—" },
    {
      key: "status",
      header: t("shopOffline.status.label"),
      cell: (row) =>
        row.status === "ACTIVE" ? null : (
          <Pill tone={row.status === "CANCELLED" ? "warn" : row.status === "PARTLY_RETURNED" ? "accent" : "muted"}>
            {t(`shopOffline.status.${row.status}`)}
          </Pill>
        ),
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("shopOffline.title")}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopOffline.title") },
        ]}
        actions={
          <>
            <Button variant="ghost" onClick={() => void exportCsv()}>
              {t("shopOffline.exportCsv")}
            </Button>
            <Button variant="secondary" href="/staff/bookstore/offline-sales/cash">
              {t("shopOffline.cashSummary")}
            </Button>
            <Button href="/staff/bookstore/offline-sales/new">{t("shopOffline.newSale")}</Button>
          </>
        }
      />
      <p className="text-body text-muted">{t("shopOffline.lead")}</p>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Field label={t("shopOffline.from")}>
          <TextInput type="date" value={filter.from ?? ""} onChange={(event) => update({ from: event.target.value })} />
        </Field>
        <Field label={t("shopOffline.to")}>
          <TextInput type="date" value={filter.to ?? ""} onChange={(event) => update({ to: event.target.value })} />
        </Field>
        <Field label={t("shopOffline.method.label")}>
          <Select value={filter.method ?? ""} onChange={(event) => update({ method: event.target.value as OfflineFilter["method"] })}>
            <option value="">{t("shopOffline.all")}</option>
            {PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {t(methodKey(method))}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("shopOffline.staff")}>
          <Select value={filter.staff ?? ""} onChange={(event) => update({ staff: event.target.value })}>
            <option value="">{t("shopOffline.all")}</option>
            {(staff.data ?? []).map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("shopOffline.status.label")}>
          <Select value={filter.status ?? "ALL"} onChange={(event) => update({ status: event.target.value as OfflineFilter["status"] })}>
            <option value="ALL">{t("shopOffline.all")}</option>
            <option value="ACTIVE">{t("shopOffline.status.ACTIVE")}</option>
            <option value="VOID">{t("shopOffline.status.CANCELLED")}</option>
          </Select>
        </Field>
        <div className="grid gap-1.5">
          <span className="text-label font-semibold">{t("shopOffline.search")}</span>
          <SearchInput value={filter.q ?? ""} onChange={(q) => update({ q })} placeholder={t("shopOffline.search")} />
        </div>
      </div>

      {totals ? (
        <section className="grid gap-2 rounded-card border border-border bg-card p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-label font-semibold">{t("shopOffline.salesCount", { count: totals.count })}</p>
            <p className="text-title tabular-nums">{formatMoney(totals.amount, locale)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {PAYMENT_METHODS.filter((method) => Number(totals.byMethod[method] ?? 0) > 0).map((method) => (
              <Pill key={method} tone="muted">
                {t(methodKey(method))}: {formatMoney(totals.byMethod[method], locale)}
              </Pill>
            ))}
          </div>
          <p className="text-meta text-muted">{t("shopOffline.totalsNote")}</p>
        </section>
      ) : null}

      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <Table
          columns={columns}
          rows={items}
          rowKey={(row) => row.id}
          loading={list.isPending}
          empty={
            <EmptyState
              title={t("shopOffline.empty")}
              action={<Button href="/staff/bookstore/offline-sales/new">{t("shopOffline.newSale")}</Button>}
            />
          }
        />
      )}

      {data ? (
        <Pagination page={page} totalPages={Math.ceil(data.total / (data.size || PAGE_SIZE))} onPage={setPage} />
      ) : null}
    </div>
  );
}
