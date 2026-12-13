"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { TextInput } from "@/components/ui/text-input";
import { Textarea } from "@/components/ui/textarea";
import { useLocale } from "@/i18n/locale-context";
import { formatMoney, formatNumber } from "@/lib/format";
import { isPhone, normalizePhone } from "@/app/(auth)/_components/validate";
import { ApiError } from "@/lib/api/errors";
import { cartBody, useDeliveryInfo, useLastAddress, usePlaceOrder, useQuote } from "@/lib/api/shop/buy";
import { useShopErrorText } from "@/lib/api/shop/client";
import type { Address, CheckoutRequest, DeliveryKind, PaymentKind, ShopInfo } from "@/lib/api/shop/types";
import { useUser } from "@/lib/auth/session-context";
import { clearCart, useCart } from "@/lib/shop/cart";
import { ShopEmpty } from "@/components/shop/kit/shop-empty";
import { DISTRICTS, districtLabel, RAJSHAHI } from "./districts";

/**
 * Checkout (PLAN 3.5): three numbered cards, delivery, payment and review, then the one button. The total the buyer sees is the
 * server's quote, and the order is sent with that total as `expectedTotal`, so a changed price stops the order.
 */
export function CheckoutPage() {
  const lastAddress = useLastAddress();
  const info = useDeliveryInfo();

  if (lastAddress.isError || info.isError) {
    return (
      <ErrorState
        onRetry={() => {
          void lastAddress.refetch();
          void info.refetch();
        }}
        error={lastAddress.error ?? info.error}
      />
    );
  }
  if (lastAddress.isPending || !info.data) {
    return <Skeleton variant="card" count={2} />;
  }
  return <CheckoutForm lastAddress={lastAddress.data ?? null} info={info.data} />;
}

type Fields = { name: string; phone: string; district: string; area: string; addressLine: string };
type FieldErrors = Partial<Record<keyof Fields, string>>;

function CheckoutForm({ lastAddress, info }: { lastAddress: Address | null; info: ShopInfo }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const user = useUser();
  const { items } = useCart();
  const errorText = useShopErrorText();
  const place = usePlaceOrder();

  const [delivery, setDelivery] = useState<DeliveryKind>("INSIDE");
  const [payment, setPayment] = useState<PaymentKind>("ONLINE");
  const [fields, setFields] = useState<Fields>(() => ({
    name: lastAddress?.recipientName ?? user?.fullName ?? "",
    phone: lastAddress?.phone ?? user?.phone ?? "",
    district: lastAddress?.district ?? "",
    area: lastAddress?.area ?? "",
    addressLine: lastAddress?.addressLine ?? "",
  }));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [priceChanged, setPriceChanged] = useState(false);
  const [awaiting, setAwaiting] = useState(false);

  const quote = useQuote(items, delivery);
  const data = quote.data;
  const fee = data?.deliveryFee ?? 0;
  const total = data?.total ?? 0;
  const problems = data ? data.lines.some((line) => line.problem) : false;

  // The server decides whether cash on delivery is allowed for this cart and buyer (quote.codAllowed). When it is not, the option
  // shows with the reason and the order goes online instead. Pickup is always paid at the centre.
  const codBlocked = Boolean(data && !data.codAllowed);
  const codUsable = info.codEnabled && !codBlocked;
  const effectivePayment: PaymentKind = delivery === "PICKUP" ? "PICKUP" : payment === "COD" && codUsable ? "COD" : "ONLINE";
  const advance = effectivePayment === "COD" && info.codAdvance && fee > 0;
  const pickup = delivery === "PICKUP";
  const district = delivery === "INSIDE" ? RAJSHAHI : fields.district;
  const canSubmit = Boolean(data) && !problems && !quote.isFetching && !place.isPending;

  // After a 503 the cart is cleared on purpose, so the waiting notice comes before the empty-cart check.
  if (awaiting) {
    return (
      <section role="status" className="mx-auto grid w-full max-w-2xl gap-4 rounded-card border border-ok/40 bg-ok/5 p-5">
        <p className="text-body text-text">{t("shopBuy.checkout.awaitingPayment")}</p>
        <Button variant="secondary" href="/books/orders" className="w-fit">
          {t("shopBuy.orders.title")}
        </Button>
      </section>
    );
  }
  if (items.length === 0) {
    return (
      <ShopEmpty message={t("shopBuy.cart.empty")}>
        <Button variant="secondary" href="/books/cart">
          {t("shopBuy.checkout.backToCart")}
        </Button>
      </ShopEmpty>
    );
  }

  function update<K extends keyof Fields>(key: K, value: string) {
    setFields((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  }

  function validate(): FieldErrors {
    const found: FieldErrors = {};
    if (!fields.name.trim()) found.name = t("shopBuy.checkout.nameRequired");
    const phone = normalizePhone(fields.phone);
    if (!phone) found.phone = t("shopBuy.checkout.phoneRequired");
    else if (!isPhone(phone)) found.phone = t("shopBuy.checkout.phoneInvalid");
    // A pickup needs only the name and the phone.
    if (pickup) return found;
    if (!district) found.district = t("shopBuy.checkout.districtRequired");
    if (!fields.area.trim()) found.area = t("shopBuy.checkout.areaRequired");
    if (!fields.addressLine.trim()) found.addressLine = t("shopBuy.checkout.addressRequired");
    return found;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setPriceChanged(false);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0 || !data || problems) return;

    const body: CheckoutRequest = {
      recipientName: fields.name.trim(),
      phone: normalizePhone(fields.phone),
      district: pickup ? null : district,
      area: pickup ? null : fields.area.trim(),
      addressLine: pickup ? null : fields.addressLine.trim(),
      items: cartBody(items),
      deliveryKind: delivery,
      paymentKind: effectivePayment,
      expectedTotal: data.total,
    };
    try {
      const started = await place.mutateAsync(body);
      // The order exists now, so the cart's job is done.
      clearCart();
      if (started.redirectUrl) window.location.assign(started.redirectUrl);
      else router.push(`/books/orders/${started.orderId}`);
    } catch (error) {
      // 503: the order was made and waits for payment in My book orders (contracts, as built).
      if (error instanceof ApiError && error.status === 503) {
        clearCart();
        setAwaiting(true);
        return;
      }
      if (error instanceof ApiError && error.message === "shopErrors.priceChanged") {
        setPriceChanged(true);
        void quote.refetch();
        return;
      }
      setFormError(errorText(error));
    }
  }

  const deliveryOptions: DeliveryKind[] = info.pickupEnabled ? ["INSIDE", "OUTSIDE", "PICKUP"] : ["INSIDE", "OUTSIDE"];
  const freeShipping = data?.freeFrom != null && data.subtotal >= data.freeFrom;
  const paymentOptions: PaymentKind[] = delivery === "PICKUP" ? ["PICKUP"] : info.codEnabled ? ["ONLINE", "COD"] : ["ONLINE"];

  const buttonText = !data
    ? t("shopBuy.checkout.placeButton")
    : effectivePayment === "ONLINE"
      ? t("shopBuy.checkout.payButton", { amount: formatMoney(total, locale) ?? "" })
      : advance
        ? t("shopBuy.checkout.payAndPlace", { fee: formatMoney(fee, locale) ?? "" })
        : t("shopBuy.checkout.placeButton");

  return (
    <form onSubmit={submit} noValidate className="mx-auto grid w-full max-w-3xl gap-5 pb-28 md:pb-0">
      <h1 className="text-title font-extrabold text-text">{t("shopBuy.checkout.title")}</h1>

      {priceChanged ? (
        <p role="alert" className="rounded-card border border-danger/40 bg-danger/5 px-4 py-3 text-label text-text">
          {t("shopBuy.checkout.priceChanged")}
        </p>
      ) : null}
      {formError ? (
        <p role="alert" className="rounded-card border border-danger/40 bg-danger/5 px-4 py-3 text-label text-text">
          {formError}
        </p>
      ) : null}

      <Step n={1} title={t("shopBuy.checkout.stepDelivery")}>
        <fieldset className="grid gap-3">
          <legend className="sr-only">{t("shopBuy.checkout.stepDelivery")}</legend>
          {deliveryOptions.map((kind) => {
            const pickup = kind === "PICKUP";
            const feeNow = pickup ? 0 : kind === "INSIDE" ? info.insideFee : info.outsideFee;
            const feeText = freeShipping || feeNow === 0 ? t("shopBuy.checkout.feeFree") : (formatMoney(feeNow, locale) ?? "");
            const days = kind === "INSIDE" ? (locale === "bn" ? info.insideDaysBn : info.insideDaysEn) : locale === "bn" ? info.outsideDaysBn : info.outsideDaysEn;
            const pickupAddress = locale === "bn" ? info.pickupAddressBn : info.pickupAddressEn;
            const pickupHours = locale === "bn" ? info.pickupHoursBn : info.pickupHoursEn;
            return (
              <ChoiceCard
                key={kind}
                name="delivery"
                value={kind}
                checked={delivery === kind}
                onChange={() => setDelivery(kind)}
                title={t(`shopBuy.delivery.${kind}`)}
                detail={
                  pickup
                    ? `${t("shopBuy.checkout.pickupAddress", { address: pickupAddress })} · ${pickupHours}`
                    : `${t("shopBuy.checkout.feeLabel", { fee: feeText })} · ${t("shopBuy.checkout.arrives", { days })}`
                }
              />
            );
          })}
        </fieldset>

        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Field label={t("shopBuy.checkout.name")} required error={errors.name}>
            <TextInput value={fields.name} onChange={(event) => update("name", event.target.value)} autoComplete="name" />
          </Field>
          <Field label={t("shopBuy.checkout.phone")} hint={t("shopBuy.checkout.phoneHint")} required error={errors.phone}>
            <TextInput
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={fields.phone}
              onChange={(event) => update("phone", event.target.value)}
            />
          </Field>
          {pickup ? null : (
            <>
              <Field
                label={t("shopBuy.checkout.district")}
                required
                hint={delivery === "INSIDE" ? t("shopBuy.checkout.districtLocked") : undefined}
                error={errors.district}
              >
                <Select
                  value={district}
                  disabled={delivery === "INSIDE"}
                  onChange={(event) => update("district", event.target.value)}
                >
                  {district ? null : <option value="">{t("shopBuy.checkout.districtRequired")}</option>}
                  {DISTRICTS.map((item) => (
                    <option key={item.en} value={item.en}>
                      {districtLabel(item.en, locale)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("shopBuy.checkout.area")} hint={t("shopBuy.checkout.areaHint")} required error={errors.area}>
                <TextInput value={fields.area} onChange={(event) => update("area", event.target.value)} />
              </Field>
              <div className="sm:col-span-2">
                <Field label={t("shopBuy.checkout.addressLine")} required error={errors.addressLine}>
                  <Textarea rows={2} value={fields.addressLine} onChange={(event) => update("addressLine", event.target.value)} autoComplete="street-address" />
                </Field>
              </div>
            </>
          )}
        </div>
        {lastAddress && !pickup ? <p className="text-meta text-muted">{t("shopBuy.checkout.lastAddress")}</p> : null}
      </Step>

      <Step n={2} title={t("shopBuy.checkout.stepPayment")}>
        <fieldset className="grid gap-3">
          <legend className="sr-only">{t("shopBuy.checkout.stepPayment")}</legend>
          {paymentOptions.map((kind) => {
            const cod = kind === "COD";
            const restAmount = total - fee;
            let hint: string | undefined;
            if (kind === "ONLINE") hint = t("shopBuy.checkout.onlineHint");
            else if (kind === "PICKUP") hint = t("shopBuy.checkout.pickupPay");
            else if (data && !codBlocked && info.codAdvance && fee > 0)
              hint = t("shopBuy.checkout.codAdvance", { fee: formatMoney(fee, locale) ?? "", rest: formatMoney(restAmount, locale) ?? "" });
            else if (data && !codBlocked) hint = t("shopBuy.checkout.codHint", { amount: formatMoney(total, locale) ?? "" });
            const warning =
              cod && codBlocked
                ? data?.codBlockedReason === "TOO_MANY_OPEN"
                  ? t("shopErrors.codTooManyOpen")
                  : t("shopErrors.codBlocked")
                : undefined;
            return (
              <ChoiceCard
                key={kind}
                name="payment"
                value={kind}
                checked={effectivePayment === kind}
                disabled={cod && !codUsable}
                onChange={() => setPayment(kind)}
                title={t(`shopBuy.payment.${kind}`)}
                detail={hint}
                warning={warning}
              />
            );
          })}
        </fieldset>
      </Step>

      <Step n={3} title={t("shopBuy.checkout.stepReview")}>
        {data ? (
          <ul className="grid gap-2 text-meta">
            {data.lines.map((line) => (
              <li key={line.bookId ?? line.setId ?? line.title} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-text">
                  {line.title} × {formatNumber(line.qty, locale)}
                </span>
                <span className="shrink-0 tabular-nums text-text">{formatMoney(line.lineTotal, locale)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-meta text-muted">{t("shopBuy.cart.checking")}</p>
        )}

        {problems ? (
          <p className="text-meta font-semibold text-danger">
            {t("shopBuy.checkout.needCart")}{" "}
            <Link href="/books/cart" className="underline underline-offset-4">
              {t("shopBuy.checkout.backToCart")}
            </Link>
          </p>
        ) : null}

        <dl className="grid gap-2 border-t border-border pt-3 text-label">
          <Row label={t("shopBuy.checkout.subtotal")} value={formatMoney(data?.subtotal ?? 0, locale)} />
          <Row label={t("shopBuy.checkout.delivery")} value={effectivePayment === "PICKUP" || fee === 0 ? t("shopBuy.checkout.feeFree") : formatMoney(fee, locale)} />
          <div className="flex items-baseline justify-between gap-3 pt-1">
            <dt className="font-semibold text-text">{t("shopBuy.checkout.total")}</dt>
            <dd className="text-card-title font-extrabold tabular-nums text-text-accent">{formatMoney(total, locale)}</dd>
          </div>
        </dl>
      </Step>

      <StickyActionBar>
        <div className="me-auto grid min-w-0 gap-0.5">
          <span className="text-meta text-muted">{t("shopBuy.checkout.total")}</span>
          <span className="text-card-title font-extrabold tabular-nums text-text-accent">{data ? formatMoney(total, locale) : "—"}</span>
        </div>
        <Button type="submit" size="lg" loading={place.isPending} disabled={!canSubmit}>
          {buttonText}
        </Button>
      </StickyActionBar>
    </form>
  );
}

/** A numbered card of the checkout. */
function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  const { locale } = useLocale();
  return (
    <section aria-labelledby={`checkout-step-${n}`} className="grid gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
      <h2 id={`checkout-step-${n}`} className="flex items-center gap-3 text-card-title font-extrabold text-text">
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-band text-label font-bold text-on-band">
          {formatNumber(n, locale)}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** One radio as a card. The label is the whole target, so the touch area is at least 44 px. */
function ChoiceCard({
  name,
  value,
  checked,
  disabled = false,
  onChange,
  title,
  detail,
  warning,
}: {
  name: string;
  value: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  title: string;
  detail?: string;
  warning?: string;
}) {
  return (
    <label
      className={cn(
        "flex min-h-11 gap-3 rounded-card border p-4 fx-transition",
        checked ? "border-accent bg-accent/5" : "border-border-control bg-card hover:bg-bg",
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="mt-1 size-4 shrink-0 accent-accent"
      />
      <span className="grid min-w-0 gap-0.5">
        <span className="text-label font-semibold text-text">{title}</span>
        {detail ? <span className="text-meta text-muted">{detail}</span> : null}
        {warning ? <span className="text-meta font-semibold text-danger">{warning}</span> : null}
      </span>
    </label>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="tabular-nums text-text">{value ?? "—"}</dd>
    </div>
  );
}
