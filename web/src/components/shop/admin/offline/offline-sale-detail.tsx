"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import { offlineReceiptPath, useOfflineSale, useVoidOfflineSale, type OfflineLine } from "@/lib/api/shop/admin-offline";
import { openStaffPdf } from "@/components/shop/admin/orders/staff-files";
import { methodKey } from "./offline-text";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, type Column } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** One sale: its lines and totals, the receipt, and a void with a reason. A sale is never removed from here. */
export function OfflineSaleDetail({ id }: { id: string }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const query = useOfflineSale(id);
  const [voiding, setVoiding] = useState(false);
  const sale = query.data;

  if (query.isPending) {
    return <Skeleton variant="card" count={3} />;
  }
  if (query.isError || !sale) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }

  const voided = Boolean(sale.voidedAt); // the API omits null fields, so test truthiness, not !== null
  const listDiffers = Number(sale.listTotal) !== Number(sale.total);
  const discount = round2(Number(sale.listTotal) - Number(sale.total));
  const showListPrice = sale.lines.some((line) => Number(line.listPrice) !== Number(line.unitPrice));

  async function printReceipt() {
    try {
      await openStaffPdf(offlineReceiptPath(id));
    } catch {
      toast({ title: t("shopOffline.printFailed"), tone: "danger" });
    }
  }

  const info: { label: string; value: string | null }[] = [
    { label: t("shopOffline.soldOn"), value: formatDate(sale.soldOn, locale) },
    { label: t("shopOffline.method.label"), value: t(methodKey(sale.paymentMethod)) },
    { label: t("shopOffline.col.buyer"), value: sale.buyerName },
    { label: t("shopOffline.phone"), value: sale.buyerPhone },
    { label: t("shopOffline.recordedBy"), value: sale.createdByName },
    { label: t("shopOffline.recordedAt"), value: formatDateTime(sale.createdAt, locale) },
    { label: t("shopOffline.note"), value: sale.note },
  ];

  const columns: Column<OfflineLine>[] = [
    { key: "item", header: t("shopOffline.col.item"), cell: (line) => <span className="font-semibold">{line.title}</span> },
    { key: "qty", header: t("shopOffline.col.qty"), align: "end", cell: (line) => <span className="tabular-nums">{formatNumber(line.qty, locale)}</span> },
    { key: "unitPrice", header: t("shopOffline.col.unitPrice"), align: "end", nowrap: true, cell: (line) => formatMoney(line.unitPrice, locale) },
    ...(showListPrice
      ? [
          {
            key: "listPrice",
            header: t("shopOffline.col.listPrice"),
            align: "end" as const,
            nowrap: true,
            cell: (line: OfflineLine) => formatMoney(line.listPrice, locale),
          },
        ]
      : []),
    {
      key: "lineTotal",
      header: t("shopOffline.col.lineTotal"),
      align: "end",
      nowrap: true,
      cell: (line) => <span className="tabular-nums">{formatMoney(line.lineTotal, locale)}</span>,
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={sale.saleCode}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopOffline.title"), href: "/staff/bookstore/offline-sales" },
          { label: sale.saleCode },
        ]}
        actions={
          <>
            <Button variant="secondary" onClick={() => void printReceipt()}>
              {t("shopOffline.printReceipt")}
            </Button>
            {voided ? null : (
              <Button variant="danger" onClick={() => setVoiding(true)}>
                {t("shopOffline.voidSale")}
              </Button>
            )}
          </>
        }
      />

      {sale.voidedAt ? (
        <div role="status" className="rounded-card border border-warn/40 bg-warn/10 p-4 text-body text-text">
          {t("shopOffline.voidedBy", {
            name: sale.voidedByName ?? "—",
            date: formatDateTime(sale.voidedAt, locale),
            reason: sale.voidReason ?? "",
          })}
        </div>
      ) : null}

      <section aria-label={t("shopOffline.title")} className="grid gap-4 rounded-card border border-border bg-card p-5">
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {info
            .filter((row) => row.value)
            .map((row) => (
              <div key={row.label} className="grid gap-0.5">
                <dt className="text-meta text-muted">{row.label}</dt>
                <dd className="text-body">{row.value}</dd>
              </div>
            ))}
        </dl>
      </section>

      <Table columns={columns} rows={sale.lines} rowKey={(line) => line.id} />

      <section className="grid w-full gap-2 justify-self-end rounded-card border border-border bg-card p-5 text-body sm:w-96">
        {listDiffers ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted">{t("shopOffline.listTotal")}</span>
            <span className="tabular-nums">{formatMoney(sale.listTotal, locale)}</span>
          </div>
        ) : null}
        {discount > 0 ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted">{t("shopOffline.discount")}</span>
            <span className="tabular-nums">{formatMoney(discount, locale)}</span>
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <span className="font-semibold">{t("shopOffline.total")}</span>
          <span className="text-title tabular-nums">{formatMoney(sale.total, locale)}</span>
        </div>
      </section>

      {voiding ? <VoidDialog id={id} onCancel={() => setVoiding(false)} onDone={() => setVoiding(false)} /> : null}
    </div>
  );
}

/** Asks for a reason, then voids the sale. The reason is required. */
function VoidDialog({ id, onCancel, onDone }: { id: string; onCancel: () => void; onDone: () => void }) {
  const { t } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const voidSale = useVoidOfflineSale();
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function confirm() {
    const trimmed = reason.trim();
    if (!trimmed) {
      setMissing(true);
      return;
    }
    setFailure(null);
    try {
      await voidSale.mutateAsync({ id, reason: trimmed });
      toast({ title: t("shopOffline.voided"), tone: "ok" });
      onDone();
    } catch (error) {
      setFailure(errorText(error));
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !voidSale.isPending) onCancel();
      }}
      title={t("shopOffline.voidTitle")}
      description={t("shopOffline.voidBody")}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={voidSale.isPending}>
            {t("shopOffline.cancel")}
          </Button>
          <Button variant="danger" loading={voidSale.isPending} onClick={() => void confirm()}>
            {t("shopOffline.voidSale")}
          </Button>
        </>
      }
    >
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void confirm();
        }}
      >
        <Field label={t("shopOffline.voidReason")} required error={missing ? t("shopCatalogAdmin.common.required") : undefined}>
          <Textarea
            maxLength={500}
            rows={3}
            invalid={missing}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setMissing(false);
            }}
          />
        </Field>
        {failure ? (
          <p role="alert" className="text-meta text-danger">
            {failure}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
