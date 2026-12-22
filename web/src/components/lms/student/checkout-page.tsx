"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { ApiError } from "@/lib/api/errors";
import { useLmsCourse, useLmsOrder, useMyLmsPayments, useStartOrder } from "@/lib/api/lms/hooks";
import type { LmsCourseDetail } from "@/lib/api/lms/types";
import { useSession } from "@/lib/auth/session-context";
import { isPhone, normalizePhone } from "@/app/(auth)/_components/validate";
import { formatDate, formatMoney, formatNumber, pickTitle } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { coursePath, useErrorText, useLmsSignedIn } from "@/components/lms/shared/lms-common";
import { accessLine } from "./course-page";
import { ReceiptLink } from "@/components/lms/shared/receipt-link";

type Choice = { kind: "FULL" } | { kind: "OPTION"; id: string };

function ChoiceCard({ selected, onSelect, title, children }: { selected: boolean; onSelect: () => void; title: string; children: React.ReactNode }) {
  return (
    <label
      className={cn(
        "grid cursor-pointer gap-2 rounded-card border bg-card p-4 transition",
        selected ? "border-accent ring-2 ring-accent/30" : "border-border hover:border-accent/60",
      )}
    >
      <span className="flex items-center gap-3">
        <input type="radio" name="plan" checked={selected} onChange={onSelect} className="size-4 accent-[var(--color-accent)]" />
        <span className="font-bold">{title}</span>
      </span>
      <span className="ps-7">{children}</span>
    </label>
  );
}

function Plans({ course }: { course: LmsCourseDetail }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const start = useStartOrder();
  const { toast } = useToast();
  const errorText = useErrorText();
  const [choice, setChoice] = useState<Choice>({ kind: "FULL" });
  const option = choice.kind === "OPTION" ? course.options.find((o) => o.id === choice.id) ?? null : null;
  const payNow = option ? option.parts[0]?.amount ?? 0 : course.pricing.effectivePrice ?? 0;
  const list = course.pricing.price ?? 0;
  const discounted = course.pricing.discountPercent !== null && (course.pricing.effectivePrice ?? list) < list;
  // The payment gateway needs a mobile number (4 Dec): it is asked here only when the account has none, then saved to it.
  const { session } = useSession();
  const accountHasPhone = session.status === "authenticated" && (session.user.hasPhone ?? Boolean(session.user.phone));
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);

  function pay() {
    // The number is checked the same way first when the account has none, so a bad one sends no request.
    const typedPhone = normalizePhone(phone);
    if (!accountHasPhone && !isPhone(typedPhone)) {
      setPhoneError(typedPhone ? t("courses.checkout.phoneInvalid") : t("courses.checkout.phoneRequired"));
      return;
    }
    setPhoneError(null);
    start.mutate(
      {
        courseId: course.id,
        purpose: option ? "INSTALMENT" : "FULL",
        optionId: option?.id ?? null,
        ...(accountHasPhone ? {} : { phone: typedPhone }),
      },
      {
        // The gateway's own page (SSLCommerz), an absolute address.
        onSuccess: (order) => {
          const url = order.redirectUrl;
          if (url.startsWith("/")) router.push(url);
          else window.location.assign(url);
        },
        onError: (error) => {
          if (error instanceof ApiError && error.code === "PHONE_REQUIRED") {
            setPhoneError(t("courses.checkout.phoneRequired"));
            return;
          }
          if (error instanceof ApiError && error.code === "DUPLICATE_PHONE") {
            setPhoneError(t("courses.checkout.phoneDuplicate"));
            return;
          }
          if (error instanceof ApiError && error.code === "VALIDATION_FAILED" && !accountHasPhone) {
            setPhoneError(t("courses.checkout.phoneInvalid"));
            return;
          }
          toast({ title: errorText(error), tone: "danger" });
        },
      },
    );
  }

  return (
    <div className="grid gap-5">
      <fieldset className="grid gap-3">
        <legend className="mb-2 text-card-title font-bold">{t("courses.checkout.how")}</legend>
        <ChoiceCard selected={choice.kind === "FULL"} onSelect={() => setChoice({ kind: "FULL" })} title={t("courses.checkout.full")}>
          <span className="flex flex-wrap items-baseline gap-2">
            <span className="text-card-title font-extrabold tabular-nums">{formatMoney(course.pricing.effectivePrice, locale)}</span>
            {discounted ? (
              <>
                <s className="text-muted tabular-nums">{formatMoney(list, locale)}</s>
                <span className="text-meta font-semibold text-accent">
                  {t("courses.checkout.discount", { percent: formatNumber(course.pricing.discountPercent ?? 0, locale) })}
                  {course.pricing.discountEndsAt ? ` · ${t("courses.checkout.until", { date: formatDate(course.pricing.discountEndsAt, locale, { year: "auto" }) })}` : ""}
                </span>
                {course.options.length ? <span className="text-meta text-muted">{t("courses.checkout.ifPaidInFull")}</span> : null}
              </>
            ) : null}
          </span>
          <span className="mt-1 block text-meta text-muted">{t("courses.checkout.fullNote")}</span>
        </ChoiceCard>
        {course.options.map((o) => (
          <ChoiceCard
            key={o.id}
            selected={choice.kind === "OPTION" && choice.id === o.id}
            onSelect={() => setChoice({ kind: "OPTION", id: o.id })}
            title={locale === "bn" ? o.labelBn : o.labelEn}
          >
            <ol className="grid gap-1 text-body">
              {o.parts.map((part, index) => (
                <li key={part.seq} className="flex flex-wrap justify-between gap-2">
                  <span className="text-muted">
                    {index === 0 ? t("courses.checkout.today") : t("courses.checkout.partOn", { n: formatNumber(part.seq, locale), date: formatDate(part.dueOn, locale, { year: "auto" }) })}
                  </span>
                  <span className="font-semibold tabular-nums">{formatMoney(part.amount, locale)}</span>
                </li>
              ))}
            </ol>
            <span className="mt-1 block text-meta text-muted">
              {t("courses.checkout.optionTotal", { amount: formatMoney(o.total, locale) ?? "" })}
              {o.total > (course.pricing.effectivePrice ?? 0) ? ` · ${t("courses.checkout.optionMore", { amount: formatMoney(o.total - (course.pricing.effectivePrice ?? 0), locale) ?? "" })}` : ""}
            </span>
          </ChoiceCard>
        ))}
      </fieldset>

      {option ? (
        <div className="flex gap-2.5 rounded-card border border-warn/50 bg-warn/10 p-3 text-body">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warn" />
          <p>{t("courses.checkout.lockRule", { count: formatNumber(course.graceDays, locale) })}</p>
        </div>
      ) : null}

      <section aria-label={t("courses.checkout.summary")} className="grid gap-3 rounded-card border border-border bg-card p-4">
        <p className="flex justify-between gap-3 text-body">
          <span>{t("courses.checkout.payNow")}</span>
          <span className="text-card-title font-extrabold tabular-nums">{formatMoney(payNow, locale)}</span>
        </p>
        <p className="text-meta text-muted">{accessLine(course, t, locale)}</p>
        {accountHasPhone ? null : (
          <Field label={t("courses.checkout.phoneLabel")} hint={t("courses.checkout.phoneHint")} error={phoneError ?? undefined} required>
            <TextInput
              id="course-checkout-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
                setPhoneError(null);
              }}
              invalid={Boolean(phoneError)}
            />
          </Field>
        )}
        <Button fullWidth loading={start.isPending} onClick={() => pay()}>
          {t("courses.checkout.pay", { amount: formatMoney(payNow, locale) ?? "" })}
        </Button>
        <p className="text-meta text-muted">{t("courses.checkout.sslNote")}</p>
      </section>
    </div>
  );
}

/** `/courses/[id]/checkout`: full price or an instalment option, the parts and dates shown before paying (plan section 10). */
export function CheckoutPage({ courseId }: { courseId: string }) {
  const { t, locale } = useLocale();
  const signedIn = useLmsSignedIn();
  const query = useLmsCourse(courseId);
  const course = query.data;
  const title = course ? pickTitle(course, locale) : t("courses.loading");
  const crumbs = [
    { label: t("courses.catalog.title"), href: "/courses" },
    { label: title, href: coursePath(courseId) },
    { label: t("courses.checkout.title") },
  ];

  let body: React.ReactNode;
  if (!signedIn) {
    body = (
      <EmptyState
        title={t("courses.checkout.signIn")}
        action={<Button href={`/login?next=${encodeURIComponent(`/courses/${courseId}/checkout`)}`}>{t("courses.checkout.signInButton")}</Button>}
      />
    );
  } else if (query.isPending) {
    body = <Skeleton variant="card" count={3} />;
  } else if (!course) {
    body = <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  } else if (course.enrolment && !["ENDED", "REVOKED"].includes(course.enrolment.status)) {
    body = <EmptyState title={t("courses.checkout.already")} action={<Button href={coursePath(courseId)}>{t("courses.checkout.toCourse")}</Button>} />;
  } else if (course.pricing.free) {
    body = <EmptyState title={t("courses.checkout.freeCourse")} action={<Button href={coursePath(courseId)}>{t("courses.checkout.toCourse")}</Button>} />;
  } else {
    body = <Plans course={course} />;
  }

  return (
    <>
      <PageHeader title={t("courses.checkout.title")} breadcrumbs={crumbs} />
      {course ? <p className="-mt-2 mb-4 font-semibold">{title}</p> : null}
      {body}
    </>
  );
}

/** `/courses/[id]/checkout/result?tran=`: where SSLCommerz sends the student back. */
export function OrderResultPage({ courseId, tranId }: { courseId: string; tranId: string }) {
  const { t, locale } = useLocale();
  const order = useLmsOrder(tranId);
  const payments = useMyLmsPayments(order.data?.status === "SUCCEEDED");
  const receiptPayment = order.data?.receiptNo ? payments.data?.find((p) => p.receiptNo === order.data?.receiptNo) : undefined;
  return (
    <>
      <PageHeader title={t("courses.result.title")} breadcrumbs={[{ label: t("courses.catalog.title"), href: "/courses" }, { label: t("courses.result.title") }]} />
      {order.isPending ? (
        <Skeleton variant="card" count={2} />
      ) : !order.data ? (
        <ErrorState error={order.error} onRetry={() => void order.refetch()} />
      ) : order.data.status === "SUCCEEDED" ? (
        <section className="grid justify-items-center gap-3 rounded-card border border-ok/40 bg-card p-6 text-center">
          <CheckCircle2 aria-hidden="true" className="size-12 text-ok" />
          <h2 className="text-card-title font-bold">{t("courses.result.paid", { amount: formatMoney(order.data.amount, locale) ?? "" })}</h2>
          <p className="text-body">{pickTitle({ titleEn: order.data.courseTitleEn, titleBn: order.data.courseTitleBn }, locale)}</p>
          {order.data.receiptNo ? <p className="text-meta text-muted">{t("courses.result.receipt", { no: order.data.receiptNo })}</p> : null}
          {receiptPayment ? <ReceiptLink paymentId={receiptPayment.id} label={t("courses.result.receiptOpen")} size="md" /> : null}
          <div className="flex flex-wrap justify-center gap-2">
            <Button href={coursePath(courseId)}>{t("courses.result.toCourse")}</Button>
            <Button variant="secondary" href="/account/payments">{t("courses.result.payments")}</Button>
          </div>
        </section>
      ) : (
        <section className="grid justify-items-center gap-3 rounded-card border border-danger/40 bg-card p-6 text-center">
          <CircleAlert aria-hidden="true" className="size-12 text-danger" />
          <h2 className="text-card-title font-bold">{t("courses.result.failed")}</h2>
          <p className="text-body text-muted">{t("courses.result.failedBody")}</p>
          <Button href={coursePath(courseId)}>{t("courses.result.back")}</Button>
        </section>
      )}
    </>
  );
}
