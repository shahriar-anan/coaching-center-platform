"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { DeleteRecordDialog } from "@/components/shop/admin/money/delete-record-dialog";
import { ReturnRefundDialog, type ReturnableLine } from "@/components/shop/admin/money/return-refund-dialog";
import { BookCover } from "@/components/shop/kit/book-cover";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Stat, StatRow } from "@/components/ui/stat";
import { Switch } from "@/components/ui/switch";
import { Table, type Column } from "@/components/ui/table";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { useLocale } from "@/i18n/locale-context";
import { useFormat } from "@/lib/format/use-format";
import { useShopErrorText } from "@/lib/api/shop/client";
import {
  useCouriers,
  useDeleteOrder,
  useOrderAction,
  useOrderDeletePreview,
  useOrderReturn,
  useReversePayment,
  useStaffOrder,
} from "@/lib/api/shop/admin-orders";
import type { Address, OrderActionKind, OrderLine, OrderEvent, ReturnInput, ReturnView, StaffOrder } from "@/lib/api/shop/types";
import { Panel } from "./panel";
import { BUTTON_KINDS, OrderActionDialog } from "./order-actions";
import { ReversePaymentDialog } from "./reverse-payment-dialog";
import { openSlipSheet, openStaffPdf } from "./staff-files";
import { statusTone } from "./shop-caps";

/** Where the staff go after an order is deleted: the list it came from. */
const ORDERS_HREF = "/staff/bookstore/orders";

/** Event kinds the history words are written for. Any other kind reads as "Updated". */
const KNOWN_EVENTS = new Set([
  "CREATED",
  "CONFIRM",
  "PHONE_CONFIRMED",
  "PACK",
  "SHIP",
  "TRACKING",
  "DELIVER",
  "READY_FOR_PICKUP",
  "COLLECT",
  "CASH_RECEIVED",
  "CANCEL",
  "REFUND",
  "REFUND_DUE",
  "RETURN",
  "NOTE",
  "ADDRESS",
]);

function eventKey(kind: string): string {
  return `shopAdmin.order.events.${KNOWN_EVENTS.has(kind) ? kind : "other"}`;
}

/** The buyer's delivery address, as staff edit it: every line is required. */
function AddressForm({
  initial,
  saving,
  onCancel,
  onSave,
}: {
  initial: Address | null | undefined;
  saving: boolean;
  onCancel: () => void;
  onSave: (address: Address) => void;
}) {
  const { t } = useLocale();
  // The form only opens for a delivery, so every part is a string here.
  const [draft, setDraft] = useState<Required<{ [K in keyof Address]: string }>>({
    recipientName: initial?.recipientName ?? "",
    phone: initial?.phone ?? "",
    district: initial?.district ?? "",
    area: initial?.area ?? "",
    addressLine: initial?.addressLine ?? "",
  });
  const complete = Object.values(draft).every((value) => value.trim().length > 0);
  const fields: (keyof Address)[] = ["recipientName", "phone", "district", "area", "addressLine"];
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!complete) return;
        onSave({
          recipientName: draft.recipientName.trim(),
          phone: draft.phone.trim(),
          district: draft.district.trim(),
          area: draft.area.trim(),
          addressLine: draft.addressLine.trim(),
        });
      }}
    >
      {fields.map((key) => (
        <Field key={key} label={t(`shopAdmin.address.${key}`)} required>
          <TextInput
            maxLength={key === "addressLine" ? 500 : 200}
            value={draft[key]}
            onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
          />
        </Field>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={saving} disabled={!complete}>
          {t("shopAdmin.action.ADDRESS.confirm")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={saving}>
          {t("common.actions.cancel")}
        </Button>
      </div>
    </form>
  );
}

/** Label and value, one line each, for the delivery and money panels. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 text-body">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="min-w-0 text-end">{children}</span>
    </div>
  );
}

/** One order for staff: its progress, items, buyer, address, delivery and money, and the steps it may take now. */
export function StaffOrderDetail({ id }: { id: string }) {
  const { t } = useLocale();
  const { formatDateTime, formatMoney } = useFormat();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const router = useRouter();
  const order = useStaffOrder(id);
  const couriers = useCouriers();
  const write = useOrderAction(id);
  const returnWrite = useOrderReturn();
  const reverseWrite = useReversePayment();
  const deleteWrite = useDeleteOrder();
  const [pending, setPending] = useState<OrderActionKind | null>(null);
  const [editing, setEditing] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // Only the Master Admin gets a delete; the preview is asked for while its dialog is open.
  const preview = useOrderDeletePreview(id, deleteOpen);

  if (order.isPending) {
    return <Skeleton variant="card" count={3} />;
  }
  if (order.isError && !order.data) {
    return <ErrorState onRetry={() => void order.refetch()} message={t("shopAdmin.order.error")} error={order.error} />;
  }
  const data = order.data;
  if (!data) {
    return null;
  }

  // The API's list may name the client-round steps too (RETURN_REFUND, DELETE, REVERSE_PAYMENT); the type does not list them yet.
  const offered: readonly string[] = data.nextActions;
  const can = (kind: string) => offered.includes(kind);
  const buttons = BUTTON_KINDS.filter(can);
  const extraButtons = ["RETURN_REFUND", "REVERSE_PAYMENT", "DELETE"].filter(can);

  /** The lines the return dialog offers: what is still out, per book or set. The API sends none unless the order shipped or was delivered. */
  const returnLines: ReturnableLine[] = data.returnable.map((line) => ({
    key: line.bookId ?? line.setId ?? line.title,
    bookId: line.bookId ?? null,
    setId: line.setId ?? null,
    title: line.title,
    sold: line.sold,
    returned: line.returned,
    unitPaid: line.unitPrice,
  }));

  async function submitReturn(input: ReturnInput) {
    try {
      await returnWrite.mutateAsync({ id, input });
      setReturnOpen(false);
      toast({ title: t("shopAdmin.order.returns.saved"), tone: "ok" });
    } catch (error) {
      throw new Error(errorText(error));
    }
  }

  async function submitReverse(note: string) {
    try {
      await reverseWrite.mutateAsync({ id, note });
      setReverseOpen(false);
      toast({ title: t("shopAdmin.order.reversed"), tone: "ok" });
    } catch (error) {
      throw new Error(errorText(error));
    }
  }

  async function submitDelete(restock: boolean) {
    try {
      await deleteWrite.mutateAsync({ id, restock });
      setDeleteOpen(false);
      toast({ title: t("shopAdmin.order.deleted"), tone: "ok" });
      router.push(ORDERS_HREF);
    } catch (error) {
      throw new Error(errorText(error));
    }
  }

  async function setPhoneConfirmed(next: boolean) {
    try {
      await write.mutateAsync({ kind: "PHONE_CONFIRMED", phoneConfirmed: next });
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  async function saveAddress(address: Address) {
    try {
      await write.mutateAsync({ kind: "ADDRESS", address });
      setEditing(false);
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  async function printInvoice() {
    try {
      await openStaffPdf(`/api/v1/staff/shop/orders/${data?.id}/invoice.pdf`);
    } catch {
      toast({ title: t("shopAdmin.common.fileFailed"), tone: "danger" });
    }
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        breadcrumbs={[
          { label: t("shopAdmin.order.back"), href: "/staff/bookstore/orders" },
          { label: data.orderNo },
        ]}
        title={t("shopAdmin.order.numberTitle", { orderNo: data.orderNo })}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => void printInvoice()}>
              {t("shopAdmin.order.documents.invoice")}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => openSlipSheet([data.id])}>
              {t("shopAdmin.order.documents.slip")}
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-3 text-meta text-muted">
        <Pill tone={statusTone(data.status)}>{t(`shopAdmin.status.${data.status}`)}</Pill>
        <span className="tabular-nums">{t("shopAdmin.order.createdAt", { date: formatDateTime(data.createdAt, { year: "auto" }) })}</span>
        <span>{t(`shopAdmin.payment.${data.paymentKind}`)}</span>
        <span>{t(`shopAdmin.delivery.${data.deliveryKind}`)}</span>
      </div>

      <StatRow className="flex-wrap sm:flex-nowrap">
        <Stat value={formatMoney(data.total) ?? ""} label={t("shopAdmin.order.money.total")} />
        <Stat value={formatMoney(data.paid) ?? ""} label={t("shopAdmin.order.money.paid")} />
        <Stat value={formatMoney(data.due) ?? ""} label={t("shopAdmin.order.money.due")} />
      </StatRow>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)]">
        <div className="grid min-w-0 gap-6">
          <Panel title={t("shopAdmin.order.items")}>
            <Table<OrderLine>
              columns={lineColumns(t, formatMoney)}
              rows={data.lines}
              rowKey={(line) => `${line.bookId ?? line.setId ?? line.title}`}
            />
          </Panel>

          <AddressPanel
            data={data}
            editing={editing}
            saving={write.isPending}
            onEdit={() => setEditing(true)}
            onCancel={() => setEditing(false)}
            onSave={saveAddress}
            canEdit={can("ADDRESS")}
          />

          <ReturnsPanel returns={data.returns} />

          <Panel
            title={t("shopAdmin.order.events.title")}
            action={
              can("NOTE") ? (
                <Button variant="secondary" size="sm" onClick={() => setPending("NOTE")}>
                  {t("shopAdmin.order.notes.add")}
                </Button>
              ) : null
            }
          >
            <ol className="grid gap-3">
              {data.events.map((event, index) => (
                <EventRow key={`${event.at}-${index}`} event={event} />
              ))}
            </ol>
          </Panel>
        </div>

        <div className="grid min-w-0 gap-6">
          <Panel title={t("shopAdmin.order.next.title")}>
            {buttons.length === 0 && extraButtons.length === 0 ? (
              <p className="text-meta text-muted">{t("shopAdmin.order.next.none")}</p>
            ) : (
              <div className="grid gap-2">
                {buttons.map((kind) => (
                  <Button
                    key={kind}
                    variant={kind === "CANCEL" ? "danger" : kind === "REFUND" || kind === "RETURN" ? "secondary" : "primary"}
                    fullWidth
                    onClick={() => setPending(kind)}
                  >
                    {t(`shopAdmin.action.${kind}.label`)}
                  </Button>
                ))}
                {can("RETURN_REFUND") ? (
                  <Button variant="secondary" fullWidth onClick={() => setReturnOpen(true)}>
                    {t("shopAdmin.action.RETURN_REFUND.label")}
                  </Button>
                ) : null}
                {can("REVERSE_PAYMENT") ? (
                  <Button variant="secondary" fullWidth onClick={() => setReverseOpen(true)}>
                    {t("shopAdmin.action.REVERSE_PAYMENT.label")}
                  </Button>
                ) : null}
                {can("DELETE") ? (
                  <Button variant="danger" fullWidth onClick={() => setDeleteOpen(true)}>
                    {t("shopAdmin.action.DELETE.label")}
                  </Button>
                ) : null}
              </div>
            )}
          </Panel>

          <Panel title={t("shopAdmin.order.buyer.title")}>
            <div className="grid gap-2 text-body">
              <Link href={`/staff/bookstore/customers/${data.buyer.userId}`} className="inline-flex min-h-11 items-center font-medium text-text-accent hover:underline">
                {data.buyer.name}
              </Link>
              <p className="text-meta text-muted tabular-nums">
                {t("shopAdmin.order.buyer.history", {
                  orders: data.buyer.orders,
                  delivered: data.buyer.delivered,
                  returned: data.buyer.returned,
                  cancelled: data.buyer.cancelled,
                })}
              </p>
              {data.buyer.codBlocked ? <Pill tone="danger">{t("shopAdmin.order.buyer.codBlocked")}</Pill> : null}
            </div>
          </Panel>

          <Panel title={t("shopAdmin.order.delivery.title")}>
            <div className="grid gap-2">
              <Row label={t("shopAdmin.order.delivery.courier")}>
                {data.courier ? data.courier.name : t("shopAdmin.order.delivery.noCourier")}
              </Row>
              <Row label={t("shopAdmin.order.delivery.tracking")}>
                {data.courier?.trackingCode ? (
                  <span className="tabular-nums">{data.courier.trackingCode}</span>
                ) : (
                  t("shopAdmin.order.delivery.noTracking")
                )}
              </Row>
              {data.courier?.trackingUrl && data.courier.trackingCode ? (
                <a
                  href={data.courier.trackingUrl.replace("{code}", encodeURIComponent(data.courier.trackingCode))}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center text-action hover:underline"
                >
                  {t("shopAdmin.order.delivery.trackParcel")}
                </a>
              ) : null}
              {data.due > 0 ? (
                <p className="text-body font-medium">{t("shopAdmin.order.delivery.cashDue", { amount: formatMoney(data.due) ?? "" })}</p>
              ) : null}
              {data.cashReceivedAt ? (
                <p className="text-meta text-muted">
                  {t("shopAdmin.order.delivery.cashReceived", { date: formatDateTime(data.cashReceivedAt, { year: "auto" }) })}
                </p>
              ) : null}
              {can("PHONE_CONFIRMED") ? (
                <Switch
                  checked={data.phoneConfirmed}
                  onCheckedChange={(next) => void setPhoneConfirmed(next)}
                  label={t("shopAdmin.order.delivery.toggle")}
                  showLabel
                  disabled={write.isPending}
                />
              ) : (
                <Row label={t("shopAdmin.order.delivery.toggle")}>
                  {data.phoneConfirmed ? t("shopAdmin.order.delivery.phoneConfirmed") : t("shopAdmin.order.delivery.phoneNotConfirmed")}
                </Row>
              )}
            </div>
          </Panel>

          <Panel title={t("shopAdmin.order.money.title")}>
            <div className="grid gap-2">
              <Row label={t("shopAdmin.order.money.items")}>{formatMoney(data.subtotal) ?? ""}</Row>
              <Row label={t("shopAdmin.order.money.listTotal")}>{formatMoney(data.listTotal) ?? ""}</Row>
              <Row label={t("shopAdmin.order.money.deliveryFee")}>{formatMoney(data.deliveryFee) ?? ""}</Row>
              <Row label={t("shopAdmin.order.money.total")}>
                <span className="font-semibold">{formatMoney(data.total) ?? ""}</span>
              </Row>
              {data.refundAmount ? (
                <Row label={t("shopAdmin.order.money.refunded")}>{formatMoney(data.refundAmount) ?? ""}</Row>
              ) : null}
              {data.cancelReason ? <p className="text-meta text-danger">{t("shopAdmin.order.cancelled", { reason: data.cancelReason })}</p> : null}
            </div>
          </Panel>
        </div>
      </div>

      {pending ? (
        <OrderActionDialog
          key={pending}
          orderId={id}
          order={data}
          kind={pending}
          couriers={couriers.data ?? []}
          onClose={() => setPending(null)}
        />
      ) : null}
      {returnOpen ? (
        <ReturnRefundDialog
          open
          onClose={() => setReturnOpen(false)}
          title={t("shopAdmin.action.RETURN_REFUND.label")}
          lines={returnLines}
          paid={data.paid}
          refunded={data.refundAmount ?? 0}
          allowRestock
          onSubmit={submitReturn}
        />
      ) : null}
      {reverseOpen ? <ReversePaymentDialog onClose={() => setReverseOpen(false)} onConfirm={submitReverse} /> : null}
      {deleteOpen ? (
        <DeleteRecordDialog
          open
          onClose={() => setDeleteOpen(false)}
          kind="order"
          preview={preview.data}
          loading={preview.isPending || preview.isFetching}
          onConfirm={submitDelete}
        />
      ) : null}
    </div>
  );
}

/** The returns of the order, oldest first: what came back, the refund, the method, the day and who recorded it. */
function ReturnsPanel({ returns }: { returns: ReturnView[] }) {
  const { t } = useLocale();
  const { formatDate, formatMoney } = useFormat();
  return (
    <Panel title={t("shopAdmin.order.returns.title")}>
      {returns.length === 0 ? (
        <p className="text-meta text-muted">{t("shopAdmin.order.returns.empty")}</p>
      ) : (
        <ol className="grid gap-3">
          {returns.map((entry) => {
            const copies = entry.lines.reduce((sum, line) => sum + line.qty, 0);
            return (
              <li key={entry.id} className="grid gap-0.5 border-s-2 border-border ps-3">
                <span className="font-medium">{t(`shopAdmin.order.returns.reason.${entry.reason}`)}</span>
                <span className="text-body tabular-nums">
                  {copies > 0 ? t("shopAdmin.order.returns.copies", { count: copies }) : null}
                  {copies > 0 && entry.refundAmount > 0 ? " · " : null}
                  {entry.refundAmount > 0
                    ? t("shopAdmin.order.returns.refund", { amount: formatMoney(entry.refundAmount) ?? "" })
                    : null}
                </span>
                {entry.refundMethod ? (
                  <span className="text-meta text-muted">{t(`shopAdmin.order.returns.method.${entry.refundMethod}`)}</span>
                ) : null}
                {entry.note ? <span className="text-body">{entry.note}</span> : null}
                <span className="text-meta text-muted tabular-nums">
                  {formatDate(entry.refundedOn, { year: "auto" })}
                  {entry.byName ? ` · ${t("shopAdmin.order.events.byName", { name: entry.byName })}` : ""}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

function lineColumns(
  t: (key: string, params?: Record<string, string | number>) => string,
  formatMoney: (value: number) => string | null,
): Column<OrderLine>[] {
  return [
    {
      key: "item",
      header: t("shopAdmin.order.items"),
      cell: (line) => (
        <span className="flex items-center gap-3">
          <span className="block w-10 shrink-0">
            <BookCover src={line.coverUrl} title={line.title} />
          </span>
          {line.bookId ? (
            <Link href={`/staff/bookstore/books/${line.bookId}`} className="font-medium hover:text-text-accent">
              {line.title}
            </Link>
          ) : (
            <span className="font-medium">{line.title}</span>
          )}
        </span>
      ),
    },
    {
      key: "price",
      header: t("shopAdmin.order.money.items"),
      align: "end",
      nowrap: true,
      cell: (line) => formatMoney(line.unitPrice) ?? "",
    },
    {
      key: "qty",
      header: "×",
      align: "end",
      cell: (line) => <span className="tabular-nums">{line.qty}</span>,
    },
    {
      key: "total",
      header: t("shopAdmin.order.money.total"),
      align: "end",
      nowrap: true,
      cell: (line) => formatMoney(line.lineTotal) ?? "",
    },
  ];
}

function AddressPanel({
  data,
  editing,
  saving,
  canEdit,
  onEdit,
  onCancel,
  onSave,
}: {
  data: StaffOrder;
  editing: boolean;
  saving: boolean;
  canEdit: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: (address: Address) => void;
}) {
  const { t } = useLocale();
  const pickup = data.deliveryKind === "PICKUP";
  return (
    <Panel
      title={t("shopAdmin.order.address.title")}
      action={
        canEdit && !editing && !pickup ? (
          <Button variant="secondary" size="sm" onClick={onEdit}>
            {t("shopAdmin.order.address.edit")}
          </Button>
        ) : null
      }
    >
      {pickup ? (
        <div className="grid gap-1 text-body">
          {data.address ? (
            <>
              <p className="font-medium">{data.address.recipientName}</p>
              <p className="tabular-nums">{data.address.phone}</p>
            </>
          ) : null}
          <p className="text-meta text-muted">{t("shopAdmin.order.address.pickup")}</p>
        </div>
      ) : editing ? (
        <AddressForm initial={data.address} saving={saving} onCancel={onCancel} onSave={onSave} />
      ) : data.address ? (
        <div className="grid gap-1 text-body">
          <p className="font-medium">{data.address.recipientName}</p>
          <p className="tabular-nums">{data.address.phone}</p>
          <p>{data.address.addressLine}</p>
          <p>
            {data.address.area}, {data.address.district}
          </p>
          {!canEdit ? <p className="text-meta text-muted">{t("shopAdmin.order.address.locked")}</p> : null}
        </div>
      ) : null}
    </Panel>
  );
}

function EventRow({ event }: { event: OrderEvent }) {
  const { t } = useLocale();
  const { formatDateTime } = useFormat();
  return (
    <li className="grid gap-0.5 border-s-2 border-border ps-3">
      <span className="font-medium">{t(eventKey(event.kind))}</span>
      {event.note ? <span className="text-body">{event.note}</span> : null}
      <span className="text-meta text-muted tabular-nums">
        {formatDateTime(event.at, { year: "auto" })}
        {event.byName ? ` · ${t("shopAdmin.order.events.byName", { name: event.byName })}` : ""}
      </span>
    </li>
  );
}
