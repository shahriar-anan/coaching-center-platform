"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { PAYMENT_METHODS, todayInDhaka, useCashSummary, type CashRow } from "@/lib/api/shop/admin-offline";
import { methodKey } from "./offline-text";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Table, type Column } from "@/components/ui/table";
import { TextInput } from "@/components/ui/text-input";

const DAY_MS = 86_400_000;
const MAX_DAYS = 92;

/** The day `days` before a Dhaka day, as YYYY-MM-DD. */
function daysBefore(day: string, days: number): string {
  const ms = new Date(day + "T00:00:00+06:00").getTime() - days * DAY_MS;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date(ms));
}

/** The number of days between two YYYY-MM-DD dates. */
function daysBetween(from: string, to: string): number {
  return (Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / DAY_MS;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** The cash taken per day, per staff member and per payment method. Void sales are left out. */
export function OfflineCashPage() {
  const { t, locale } = useLocale();
  const today = todayInDhaka();
  const [from, setFrom] = useState(() => daysBefore(today, 6));
  const [to, setTo] = useState(today);
  const tooLong = Boolean(from && to) && daysBetween(from, to) > MAX_DAYS;
  const ready = Boolean(from && to) && !tooLong;
  const cash = useCashSummary(ready ? from : "", ready ? to : "");
  const rows = ready ? (cash.data ?? []) : [];

  const byMethod = PAYMENT_METHODS.map((method) => ({
    method,
    amount: round2(rows.filter((row) => row.paymentMethod === method).reduce((sum, row) => sum + Number(row.amount), 0)),
  }));
  const grandTotal = round2(rows.reduce((sum, row) => sum + Number(row.amount), 0));

  const columns: Column<CashRow>[] = [
    { key: "date", header: t("shopOffline.col.date"), nowrap: true, cell: (row) => formatDate(row.soldOn, locale) },
    { key: "staff", header: t("shopOffline.staff"), cell: (row) => row.staffName ?? "—" },
    { key: "method", header: t("shopOffline.method.label"), cell: (row) => t(methodKey(row.paymentMethod)) },
    {
      key: "sales",
      header: t("shopOffline.col.sales"),
      align: "end",
      cell: (row) => <span className="tabular-nums">{formatNumber(row.count, locale)}</span>,
    },
    {
      key: "amount",
      header: t("shopOffline.col.amount"),
      align: "end",
      nowrap: true,
      cell: (row) => <span className="tabular-nums">{formatMoney(row.amount, locale)}</span>,
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("shopOffline.cashTitle")}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopOffline.title"), href: "/staff/bookstore/offline-sales" },
          { label: t("shopOffline.cashSummary") },
        ]}
      />
      <p className="text-body text-muted">{t("shopOffline.cashLead")}</p>

      <div className="grid gap-3 sm:max-w-md sm:grid-cols-2">
        <Field label={t("shopOffline.from")}>
          <TextInput type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        </Field>
        <Field label={t("shopOffline.to")}>
          <TextInput type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </Field>
      </div>
      {tooLong ? (
        <p role="alert" className="text-body text-danger">
          {t("shopOffline.rangeTooLong")}
        </p>
      ) : null}

      {cash.isError && ready ? (
        <ErrorState error={cash.error} onRetry={() => void cash.refetch()} />
      ) : (
        <Table
          columns={columns}
          rows={rows}
          rowKey={(row) => `${row.soldOn}:${row.staffId}:${row.paymentMethod}`}
          loading={ready && cash.isPending}
          empty={ready ? <p className="rounded-card border border-border bg-card p-5 text-body text-muted">{t("shopOffline.noCash")}</p> : null}
        />
      )}

      {ready && rows.length > 0 ? (
        <section className="grid w-full gap-2 justify-self-end rounded-card border border-border bg-card p-5 text-body sm:w-96">
          {byMethod
            .filter((item) => item.amount > 0)
            .map((item) => (
              <div key={item.method} className="flex items-center justify-between gap-3">
                <span className="text-muted">{t(methodKey(item.method))}</span>
                <span className="tabular-nums">{formatMoney(item.amount, locale)}</span>
              </div>
            ))}
          <div className="flex items-center justify-between gap-3 border-t border-border pt-2">
            <span className="font-semibold">{t("shopOffline.grandTotal")}</span>
            <span className="text-title tabular-nums">{formatMoney(grandTotal, locale)}</span>
          </div>
        </section>
      ) : null}
    </div>
  );
}
