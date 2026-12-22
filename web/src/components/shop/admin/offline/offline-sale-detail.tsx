"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import { districtLabel } from "@/components/shop/buy/districts";
import { useShopCan } from "@/components/shop/admin/catalog/shop-can";
import {
  offlineReceiptPath,
  useDeleteOfflineSale,
  useOfflineDeletePreview,
  useOfflineReturn,
  useOfflineSale,
  useVoidOfflineSale,
  type OfflineLine,
  type OfflineSale,
} from "@/lib/api/shop/admin-offline";
import type { ReturnView } from "@/lib/api/shop/types";
import { openStaffPdf } from "@/components/shop/admin/orders/staff-files";
import { DeleteRecordDialog } from "@/components/shop/admin/money/delete-record-dialog";
import { ReturnRefundDialog, type ReturnableLine } from "@/components/shop/admin/money/return-refund-dialog";
import { round2 } from "@/components/shop/admin/money/money-text";
import { methodKey } from "./offline-text";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Pill, type PillTone } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, type Column } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";

const STATUS_TONE: Record<OfflineSale["status"], PillTone> = {
  ACTIVE: "ok",
  CANCELLED: "warn",
  PARTLY_RETURNED: "accent",
  RETURNED: "muted",
};

/** What one copy of a line was paid, after its share of the whole-sale discount (CONTRACTS 3.4). */
function unitPaidOf(sale: OfflineSale, line: OfflineLine): number {
  const factor = sale.subtotal > 0 ? 1 - sale.saleDiscount / sale.subtotal : 1;
  return round2((line.lineTotal / line.qty) * factor);
}

/**
 * One sale: its lines and totals, the courier details, the returns, and the receipt and courier slip. A sale is cancelled here
 * (the copies still out go back), returns are recorded here, and the Master Admin may delete it for good.
 */
export function OfflineSaleDetail({ id }: { id: string }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const router = useRouter();
  const can = useShopCan();
  const query = useOfflineSale(id);
  const [cancelling, setCancelling] = useState(false);
  const [returning, setReturning] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const preview = useOfflineDeletePreview(id, deleting);
  const removeSale = useDeleteOfflineSale();
  const giveBack = useOfflineReturn();
  const sale = query.data;

  if (query.isPending) {
    return <Skeleton variant="card" count={3} />;
  }
  if (query.isError || !sale) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }

  const cancelled = Boolean(sale.voidedAt) || sale.status === "CANCELLED"; // the API omits null fields, so test truthiness
  const copiesLeft = sale.lines.reduce((sum, line) => sum + Math.max(0, line.qty - line.returnedQty), 0);
  const refundLeft = round2(sale.total - sale.refunded);
  const canReturn = !cancelled && (copiesLeft > 0 || refundLeft > 0);
  const bookDiscount = round2(Number(sale.listTotal) - Number(sale.subtotal));
  const listDiffers = Number(sale.listTotal) !== Number(sale.subtotal);
  const showListPrice = sale.lines.some((line) => Number(line.listPrice) !== Number(line.unitPrice));
  const hasReturnedLines = sale.lines.some((line) => line.returnedQty > 0);
  const courier = sale.courier ?? null;

  async function printReceipt() {
    try {
      await openStaffPdf(offlineReceiptPath(id));
    } catch {
      toast({ title: t("shopOffline.printFailed"), tone: "danger" });
    }
  }

  function printCourierSlip() {
    window.open(`/staff/bookstore/print/slips?sale=${encodeURIComponent(id)}`, "_blank", "noopener");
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

  const courierRows: { label: string; value: string | null }[] = courier
    ? [
        { label: t("shopOffline.shipName"), value: courier.name },
        { label: t("shopOffline.shipPhone"), value: courier.phone },
        { label: t("shopOffline.shipDistrict"), value: districtLabel(courier.district, locale) },
        { label: t("shopOffline.shipArea"), value: courier.area ?? null },
        { label: t("shopOffline.shipAddress"), value: courier.addressLine },
        { label: t("shopOffline.courier"), value: courier.courierName ?? null },
        { label: t("shopOffline.collect"), value: formatMoney(courier.collectAmount, locale) },
        {
          label: t("shopOffline.weight"),
          value: courier.weightGrams ? t("shopOffline.weightValue", { grams: formatNumber(courier.weightGrams, locale) }) : null,
        },
      ]
    : [];

  const lineColumns: Column<OfflineLine>[] = [
    { key: "item", header: t("shopOffline.col.item"), cell: (line) => <span className="font-semibold">{line.title}</span> },
    { key: "qty", header: t("shopOffline.col.qty"), align: "end", cell: (line) => <span className="tabular-nums">{formatNumber(line.qty, locale)}</span> },
    ...(hasReturnedLines
      ? [
          {
            key: "returned",
            header: t("shopOffline.colReturned"),
            align: "end" as const,
            cell: (line: OfflineLine) => <span className="tabular-nums">{formatNumber(line.returnedQty, locale)}</span>,
          },
        ]
      : []),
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

  const returnColumns: Column<ReturnView>[] = [
    { key: "date", header: t("shopOffline.col.date"), nowrap: true, cell: (row) => formatDate(row.refundedOn, locale) },
    {
      key: "reason",
      header: t("shopReturns.reasonLabel"),
      cell: (row) => (
        <span className="grid gap-0.5">
          <span>{t(`shopReturns.reason.${row.reason}`)}</span>
          {row.note ? <span className="text-meta text-muted">{row.note}</span> : null}
        </span>
      ),
    },
    {
      key: "copies",
      header: t("shopOffline.col.copies"),
      align: "end",
      cell: (row) => <span className="tabular-nums">{formatNumber(row.lines.reduce((sum, line) => sum + line.qty, 0), locale)}</span>,
    },
    {
      key: "refund",
      header: t("shopReturns.refundLabel"),
      align: "end",
      nowrap: true,
      cell: (row) => <span className="tabular-nums">{row.refundAmount > 0 ? formatMoney(row.refundAmount, locale) : "—"}</span>,
    },
    {
      key: "method",
      header: t("shopReturns.methodLabel"),
      cell: (row) => (row.refundMethod ? t(`shopReturns.method.${row.refundMethod}`) : "—"),
    },
    { key: "by", header: t("shopOffline.recordedBy"), cell: (row) => row.byName || "—" },
  ];

  const returnLines: ReturnableLine[] = sale.lines.map((line) => ({
    key: line.id,
    lineId: line.id,
    bookId: line.bookId,
    setId: line.setId,
    title: line.title,
    sold: line.qty,
    returned: line.returnedQty,
    unitPaid: unitPaidOf(sale, line),
  }));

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
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void printReceipt()}>
              {t("shopOffline.printReceipt")}
            </Button>
            {courier ? (
              <Button variant="secondary" onClick={printCourierSlip}>
                {t("shopOffline.printCourierSlip")}
              </Button>
            ) : null}
            {canReturn ? (
              <Button variant="secondary" onClick={() => setReturning(true)}>
                {t("shopReturns.returnTitle")}
              </Button>
            ) : null}
            {cancelled ? null : (
              <Button variant="secondary" onClick={() => setCancelling(true)}>
                {t("shopOffline.voidSale")}
              </Button>
            )}
            {can.delete ? (
              <Button variant="danger" onClick={() => setDeleting(true)}>
                {t("shopReturns.deleteSaleButton")}
              </Button>
            ) : null}
          </div>
        }
      />

      {cancelled && sale.voidedAt ? (
        <div role="status" className="rounded-card border border-warn/40 bg-warn/10 p-4 text-body text-text">
          {t("shopOffline.voidedBy", {
            name: sale.voidedByName ?? "—",
            date: formatDateTime(sale.voidedAt, locale),
            reason: sale.voidReason ?? "",
          })}
        </div>
      ) : null}

      <section aria-label={t("shopOffline.title")} className="grid gap-4 rounded-card border border-border bg-card p-5">
        <div>
          <Pill tone={STATUS_TONE[sale.status]}>{t(`shopOffline.status.${sale.status}`)}</Pill>
        </div>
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

      <Table columns={lineColumns} rows={sale.lines} rowKey={(line) => line.id} />

      <section className="grid w-full gap-2 justify-self-end rounded-card border border-border bg-card p-5 text-body sm:w-96">
        {listDiffers ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted">{t("shopOffline.listTotal")}</span>
            <span className="tabular-nums">{formatMoney(sale.listTotal, locale)}</span>
          </div>
        ) : null}
        {bookDiscount > 0 ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted">{t("shopOffline.discount")}</span>
            <span className="tabular-nums">{formatMoney(bookDiscount, locale)}</span>
          </div>
        ) : null}
        {sale.saleDiscount > 0 ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">{t("shopOffline.subtotal")}</span>
              <span className="tabular-nums">{formatMoney(sale.subtotal, locale)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">
                {sale.saleDiscountPercent
                  ? t("shopOffline.wholeSaleDiscountPercent", { percent: formatNumber(sale.saleDiscountPercent, locale) })
                  : t("shopOffline.wholeSaleDiscount")}
              </span>
              <span className="tabular-nums">{formatMoney(sale.saleDiscount, locale)}</span>
            </div>
          </>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <span className="font-semibold">{t("shopOffline.total")}</span>
          <span className="text-title tabular-nums">{formatMoney(sale.total, locale)}</span>
        </div>
      </section>

      {courier ? (
        <section aria-label={t("shopOffline.sendByCourier")} className="grid gap-4 rounded-card border border-border bg-card p-5">
          <h2 className="text-label font-semibold">{t("shopOffline.sendByCourier")}</h2>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {courierRows
              .filter((row) => row.value)
              .map((row) => (
                <div key={row.label} className="grid gap-0.5">
                  <dt className="text-meta text-muted">{row.label}</dt>
                  <dd className="text-body">{row.value}</dd>
                </div>
              ))}
          </dl>
        </section>
      ) : null}

      {sale.returns.length > 0 ? (
        <section aria-labelledby="offline-returns-title" className="grid gap-3">
          <h2 id="offline-returns-title" className="text-label font-semibold">
            {t("shopOffline.returnsTitle")}
          </h2>
          <Table columns={returnColumns} rows={sale.returns} rowKey={(row) => row.id} />
        </section>
      ) : null}

      {cancelling ? <CancelDialog id={id} onCancel={() => setCancelling(false)} onDone={() => setCancelling(false)} /> : null}

      <ReturnRefundDialog
        open={returning}
        onClose={() => setReturning(false)}
        title={t("shopReturns.returnTitle")}
        lines={returnLines}
        paid={sale.total}
        refunded={sale.refunded}
        allowRestock
        onSubmit={async (input) => {
          await giveBack.mutateAsync({ id, body: input });
          toast({ title: t("shopOffline.returnSaved"), tone: "ok" });
        }}
      />

      <DeleteRecordDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        kind="sale"
        preview={preview.data}
        loading={preview.isPending}
        onConfirm={async (restock) => {
          await removeSale.mutateAsync({ id, restock });
          toast({ title: t("shopOffline.deleteSaved"), tone: "ok" });
          router.push("/staff/bookstore/offline-sales");
        }}
      />
    </div>
  );
}

/** Asks for a reason, then cancels the sale: the copies still out go back to stock and the sale leaves the income. */
function CancelDialog({ id, onCancel, onDone }: { id: string; onCancel: () => void; onDone: () => void }) {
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
