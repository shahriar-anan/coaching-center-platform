"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Pill, type PillTone } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Stepper, type StepperStep } from "@/components/ui/stepper";
import { useToast } from "@/components/ui/toast";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { isSafeHref } from "@/lib/format/rich-text";
import { apiBlob } from "@/lib/api/client";
import { isNotFoundError } from "@/lib/api/errors";
import { useCancelOrder, useDeliveryInfo, useMyOrder, usePayOrder } from "@/lib/api/shop/buy";
import { useShopErrorText } from "@/lib/api/shop/client";
import type { MyOrder, OrderLine, OrderStatus } from "@/lib/api/shop/types";
import { addToCart } from "@/lib/shop/cart";
import { BookCover } from "@/components/shop/kit/book-cover";
import { bookPath } from "@/components/shop/kit/shop-text";
import { ShopEmpty } from "@/components/shop/kit/shop-empty";

const statusTone: Record<OrderStatus, PillTone> = {
  AWAITING_PAYMENT: "warn",
  PLACED: "accent",
  CONFIRMED: "accent",
  PACKED: "accent",
  SHIPPED: "accent",
  READY_FOR_PICKUP: "accent",
  DELIVERED: "ok",
  COLLECTED: "ok",
  CANCELLED: "danger",
  RETURNED: "danger",
  EXPIRED: "muted",
};

/** One order: its progress, the courier, the books, the address, the payments, and the actions the order still allows. */
export function MyBookOrder({ id }: { id: string }) {
  const { t, locale } = useLocale();
  const order = useMyOrder(id);
  const info = useDeliveryInfo();
  const searchParams = useSearchParams();
  const payment = searchParams.get("payment");

  if (order.isError) {
    if (isNotFoundError(order.error)) {
      return <ShopEmpty message={t("shopBuy.order.notFound")}>{backLink(t)}</ShopEmpty>;
    }
    return <ErrorState onRetry={() => void order.refetch()} error={order.error} />;
  }
  if (order.isPending) return <Skeleton variant="card" count={2} />;

  const banner =
    payment === "ok"
      ? { tone: "ok" as const, text: t("shopBuy.order.paymentOk") }
      : payment === "failed"
        ? { tone: "danger" as const, text: t("shopBuy.order.paymentFailed") }
        : payment === "cancelled"
          ? { tone: "danger" as const, text: t("shopBuy.order.paymentCancelled") }
          : null;

  // The shop's refund policy, in the language the student reads; shown under the order only when the shop has written one.
  const refundPolicy = (locale === "bn" ? info.data?.refundPolicyBn : info.data?.refundPolicyEn)?.trim() ?? "";

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-5">
      {backLink(t)}
      <header className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-title font-extrabold text-text">{t("shopBuy.order.title", { orderNo: order.data.orderNo })}</h1>
          <Pill tone={statusTone[order.data.status]}>{t(`shopBuy.status.${order.data.status}`)}</Pill>
        </div>
        <p className="text-meta text-muted">
          {t("shopBuy.orders.orderedOn", { date: formatDate(order.data.createdAt, locale, { year: "auto" }) })}
        </p>
      </header>

      {banner ? (
        <p role="status" className={`rounded-card border px-4 py-3 text-label text-text ${banner.tone === "ok" ? "border-ok/40 bg-ok/5" : "border-danger/40 bg-danger/5"}`}>
          {banner.text}
        </p>
      ) : null}

      <OrderActions order={order.data} />

      <Section title={t("shopBuy.order.progress")}>
        <Progress order={order.data} />
      </Section>

      {order.data.courier ? (
        <Section title={t("shopBuy.order.courier")}>
          <CourierLine order={order.data} />
        </Section>
      ) : null}

      <Section title={t("shopBuy.order.books")}>
        <ul className="grid gap-3">
          {order.data.lines.map((line) => (
            <li key={line.bookId ?? line.setId ?? line.title}>
              <LineRow line={line} />
            </li>
          ))}
        </ul>
      </Section>

      <Section title={order.data.deliveryKind === "PICKUP" ? t("shopBuy.order.pickupAddress") : t("shopBuy.order.address")}>
        {order.data.deliveryKind === "PICKUP" ? (
          <p className="text-body text-text">{locale === "bn" ? info.data?.pickupAddressBn : info.data?.pickupAddressEn}</p>
        ) : order.data.address ? (
          <div className="grid gap-0.5 text-body text-text">
            <p className="font-semibold">{order.data.address.recipientName}</p>
            <p className="tabular-nums">{order.data.address.phone}</p>
            <p>
              {order.data.address.addressLine}, {order.data.address.area}, {order.data.address.district}
            </p>
          </div>
        ) : null}
      </Section>

      <Section title={t("shopBuy.order.payments")}>
        <dl className="grid gap-2 text-label">
          <Row label={t("shopBuy.order.method")} value={t(`shopBuy.payment.${order.data.paymentKind}`)} />
          <Row label={t("shopBuy.order.deliveryKind")} value={t(`shopBuy.delivery.${order.data.deliveryKind}`)} />
          <Row label={t("shopBuy.order.subtotal")} value={formatMoney(order.data.subtotal, locale)} />
          <Row
            label={t("shopBuy.order.fee")}
            value={order.data.deliveryFee === 0 ? t("shopBuy.checkout.feeFree") : formatMoney(order.data.deliveryFee, locale)}
          />
          <Row label={t("shopBuy.order.total")} value={formatMoney(order.data.total, locale)} strong />
          <Row label={t("shopBuy.order.paid")} value={formatMoney(order.data.paid, locale)} />
          {order.data.due > 0 ? <Row label={t("shopBuy.order.due")} value={formatMoney(order.data.due, locale)} strong /> : null}
        </dl>
      </Section>

      {refundPolicy ? (
        <Section title={t("shopBuy.order.refundPolicy")}>
          <p className="whitespace-pre-line text-body text-text">{refundPolicy}</p>
        </Section>
      ) : null}
    </div>
  );
}

function backLink(t: (key: string) => string) {
  return (
    <Link href="/books/orders" className="inline-flex min-h-11 items-center text-label font-semibold text-text-accent underline underline-offset-4">
      {t("shopBuy.order.allOrders")}
    </Link>
  );
}

/** Pay now, cancel, the receipt and buy again: only the ones the order allows, as the server says. */
function OrderActions({ order }: { order: MyOrder }) {
  const { t } = useLocale();
  const router = useRouter();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const pay = usePayOrder(order.id);
  const cancel = useCancelOrder(order.id);
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function payNow() {
    try {
      const started = await pay.mutateAsync();
      if (started.redirectUrl) window.location.assign(started.redirectUrl);
      else toast({ title: t("shopBuy.order.paymentFailed"), tone: "danger" });
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  /** The receipt opens in a new tab at once (so a phone does not block it), and the PDF is loaded into it when it arrives. */
  async function openReceipt() {
    const tab = typeof window !== "undefined" ? window.open("about:blank", "_blank") : null;
    try {
      const blob = await apiBlob(`/api/v1/shop/orders/${order.id}/receipt.pdf`);
      const url = URL.createObjectURL(blob);
      if (tab) tab.location.href = url;
      else window.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
    } catch (error) {
      tab?.close();
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  function buyAgain() {
    for (const line of order.lines) {
      if (line.bookId) addToCart({ bookId: line.bookId, qty: line.qty });
      else if (line.setId) addToCart({ setId: line.setId, qty: line.qty });
    }
    toast({ title: t("shopBuy.order.buyAgainDone"), tone: "ok" });
    router.push("/books/cart");
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {order.canPay ? (
        <Button size="lg" loading={pay.isPending} onClick={() => void payNow()}>
          {t("shopBuy.order.payNow")}
        </Button>
      ) : null}
      {order.hasReceipt ? (
        <Button variant="secondary" onClick={() => void openReceipt()}>
          {t("shopBuy.order.openReceipt")}
        </Button>
      ) : null}
      <Button variant="secondary" onClick={buyAgain}>
        {t("shopBuy.order.buyAgain")}
      </Button>
      {order.canCancel ? (
        <Button variant="danger" onClick={() => setConfirmOpen(true)}>
          {t("shopBuy.order.cancel")}
        </Button>
      ) : null}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t("shopBuy.order.cancelTitle", { orderNo: order.orderNo })}
        body={`${t("shopBuy.order.cancelBody")} ${t("shopBuy.order.cancelRefund")}`}
        confirmLabel={t("shopBuy.order.cancelConfirm")}
        tone="danger"
        onConfirm={async () => {
          try {
            await cancel.mutateAsync();
          } catch (error) {
            throw new Error(errorText(error));
          }
        }}
      />
    </div>
  );
}

/** The timeline as the vertical steps; the last one reached is the current one. */
function Progress({ order }: { order: MyOrder }) {
  const { t, locale } = useLocale();
  const last = order.timeline.length - 1;
  const steps: StepperStep[] = order.timeline.map((step, index) => ({
    key: `${step.status}-${index}`,
    label: t(`shopBuy.status.${step.status}`),
    state: index === last ? "info" : "done",
    note: formatDate(step.at, locale, { year: "auto" }),
  }));
  if (steps.length === 0) return null;
  return <Stepper steps={steps} />;
}

function CourierLine({ order }: { order: MyOrder }) {
  const { t } = useLocale();
  const courier = order.courier;
  if (!courier) return null;
  // The tracking address may hold a {code} placeholder; only a web address is linked.
  const url = courier.trackingUrl ? courier.trackingUrl.replace("{code}", encodeURIComponent(courier.trackingCode ?? "")) : null;
  return (
    <div className="grid gap-1 text-body text-text">
      <p className="font-semibold">{courier.name}</p>
      {courier.trackingCode ? <p className="text-meta text-muted">{t("shopBuy.order.trackingCode", { code: courier.trackingCode })}</p> : null}
      {url && isSafeHref(url) ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="w-fit text-label font-semibold text-text-accent underline underline-offset-4">
          {t("shopBuy.order.track")}
        </a>
      ) : null}
    </div>
  );
}

function LineRow({ line }: { line: OrderLine }) {
  const { locale } = useLocale();
  const href = line.bookId ? bookPath(line.bookId) : null;
  const title = <span className="line-clamp-2 text-body font-semibold text-text">{line.title}</span>;
  return (
    <div className="flex min-w-0 gap-4">
      <div className="w-14 shrink-0">
        <BookCover src={line.coverUrl} title={line.title} />
      </div>
      <div className="grid min-w-0 flex-1 gap-1">
        {href ? <Link href={href} className="min-w-0">{title}</Link> : title}
        <p className="text-meta text-muted tabular-nums">
          {formatNumber(line.qty, locale)} × {formatMoney(line.unitPrice, locale)}
        </p>
      </div>
      <span className="shrink-0 self-start text-label font-bold tabular-nums text-text">{formatMoney(line.lineTotal, locale)}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3 rounded-card border border-border bg-card p-4 sm:p-5">
      <h2 className="text-card-title font-extrabold text-text">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string | null; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={strong ? "font-bold tabular-nums text-text-accent" : "tabular-nums text-text"}>{value ?? "—"}</dd>
    </div>
  );
}
