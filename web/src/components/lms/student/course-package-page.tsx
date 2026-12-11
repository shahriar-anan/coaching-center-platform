"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { ApiError, isNotFoundError } from "@/lib/api/errors";
import { useLmsPackage, useLmsPackageOrder, useMyLmsPayments, useStartPackageOrder } from "@/lib/api/lms/hooks";
import type { LmsPackage } from "@/lib/api/lms/types";
import { useSession } from "@/lib/auth/session-context";
import { isPhone, normalizePhone } from "@/app/(auth)/_components/validate";
import { formatMoney, formatNumber, pickText, pickTitle } from "@/lib/format";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { NotFoundState } from "@/components/ui/not-found-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { RichTextView } from "@/components/ui/rich-text-view";
import { Skeleton } from "@/components/ui/skeleton";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { DetailLayout, detailFrame } from "@/components/student/catalog/detail-layout";
import { IncludedList } from "@/components/student/catalog/included-list";
import { PriceLine } from "@/components/student/catalog/price-line";
import { priceLabel } from "@/components/student/catalog/price-view";
import { PackageCover } from "@/components/ui/package/package-cover";
import { assetSrc, coursePath, useErrorText } from "@/components/lms/shared/lms-common";
import { ReceiptLink } from "@/components/lms/shared/receipt-link";
import { CourseCard } from "./course-card";
import { coursePackagePath } from "./course-package-card";

const PACKAGES_HREF = "/packages?kind=course";

/** `/courses/packages/<id>`: what the package holds, what it saves, and the purchase (always paid in full). */
export function CoursePackagePage({ packageId }: { packageId: string }) {
  const { t, locale } = useLocale();
  const query = useLmsPackage(packageId);
  const crumbs = [
    { label: t("catalog.home"), href: "/" },
    { label: t("courses.packages.back"), href: PACKAGES_HREF },
  ];

  if (query.isPending) {
    return (
      <>
        <PageHeader title={t("courses.loading")} breadcrumbs={crumbs} />
        <Skeleton variant="card" count={3} />
      </>
    );
  }
  if (query.isError && isNotFoundError(query.error)) {
    return (
      <>
        <PageHeader title={t("courses.packages.notFound")} breadcrumbs={crumbs} />
        <NotFoundState title={t("courses.packages.notFound")} body={t("courses.notFoundBody")} backHref={PACKAGES_HREF} backLabel={t("courses.packages.back")} />
      </>
    );
  }
  if (!query.data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const pack = query.data;
  const title = pickTitle(pack, locale);
  const description = pickText({ ...pack }, "description", locale);
  return (
    <div className={detailFrame}>
      <Breadcrumbs items={[...crumbs, { label: title }]} />
      <DetailLayout
        header={
          <header className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="muted">{t("courses.packages.kind")}</Pill>
              {pack.popular ? <Pill tone="warn">{t("courses.card.popular")}</Pill> : null}
            </div>
            <h1 className="text-2xl font-extrabold leading-tight tracking-tight md:text-3xl">{title}</h1>
            <p className="text-meta text-muted">{t("courses.packages.courseCount", { count: formatNumber(pack.courses.length, locale) })}</p>
            {description ? <RichTextView value={description} /> : null}
          </header>
        }
        card={<PackageBuyCard pack={pack} />}
        cover={<PackageCover band src={pack.coverUrl ? assetSrc(pack.coverUrl) : null} alt={title} type={null} title={title} className="rounded-card" />}
      >
        <section aria-labelledby="package-courses" className="grid gap-4">
          <h2 id="package-courses" className="text-card-title font-bold">{t("courses.packages.inThis")}</h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {pack.courses.map((course) => (
              <li key={course.id} className="relative min-w-0">
                <CourseCard course={course} />
                {pack.heldCourseIds.includes(course.id) && !course.enrolled ? (
                  <span className="absolute end-3 top-3">
                    <Pill tone="ok">{t("courses.packages.ownedTag")}</Pill>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      </DetailLayout>
    </div>
  );
}

/** The price, the saving against buying each course, and the pay button. Refused, with the course named, when the student holds one. */
function PackageBuyCard({ pack }: { pack: LmsPackage }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const start = useStartPackageOrder();
  const { toast } = useToast();
  const errorText = useErrorText();
  const { session } = useSession();
  const accountHasPhone = session.status === "authenticated" && (session.user.hasPhone ?? Boolean(session.user.phone));
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const pays = pack.pricing.effectivePrice ?? pack.pricing.price ?? 0;
  const saving = pack.worth - pays;
  const held = pack.courses.find((course) => pack.heldCourseIds.includes(course.id));
  const loginHref = `/login?next=${encodeURIComponent(coursePackagePath(pack.id))}`;

  function pay() {
    const typedPhone = normalizePhone(phone);
    if (!accountHasPhone && !isPhone(typedPhone)) {
      setPhoneError(typedPhone ? t("courses.checkout.phoneInvalid") : t("courses.checkout.phoneRequired"));
      return;
    }
    setPhoneError(null);
    start.mutate(
      { packageId: pack.id, ...(accountHasPhone ? {} : { phone: typedPhone }) },
      {
        onSuccess: (order) => {
          const url = order.redirectUrl;
          if (url.startsWith("/")) router.push(url);
          else window.location.assign(url);
        },
        onError: (error) => {
          if (error instanceof ApiError && error.code === "PHONE_REQUIRED") return setPhoneError(t("courses.checkout.phoneRequired"));
          if (error instanceof ApiError && error.code === "DUPLICATE_PHONE") return setPhoneError(t("courses.checkout.phoneDuplicate"));
          if (error instanceof ApiError && error.code === "VALIDATION_FAILED" && !accountHasPhone) return setPhoneError(t("courses.checkout.phoneInvalid"));
          toast({ title: errorText(error), tone: "danger" });
        },
      },
    );
  }

  return (
    <section aria-label={t("courses.packages.kind")} className="grid gap-4 rounded-card border border-border border-t-4 border-t-accent bg-card p-5 fx:shadow-elev-2">
      <div className="grid gap-1">
        <PriceLine label={priceLabel(pack.pricing)} size="detail" />
        {saving > 0 ? (
          <p className="flex flex-wrap items-baseline gap-x-3 text-body">
            <span className="text-muted">
              {t("courses.packages.worthLabel")} <s className="tabular-nums">{formatMoney(pack.worth, locale)}</s>
            </span>
            <span className="font-semibold text-ok">{t("courses.packages.saving", { amount: formatMoney(saving, locale) ?? "" })}</span>
          </p>
        ) : null}
      </div>
      <IncludedList items={pack.courses.map((course) => pickTitle(course, locale))} />
      <p className="text-meta text-muted">{t("courses.packages.fullOnly")}</p>
      {!pack.signedIn ? (
        <>
          <p className="text-meta text-muted">{t("courses.packages.signIn")}</p>
          <Button fullWidth href={loginHref}>{t("courses.checkout.signInButton")}</Button>
        </>
      ) : held ? (
        <div role="note" className="flex gap-2.5 rounded-card border border-warn/50 bg-warn/10 p-3 text-body">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warn" />
          <p>{t("courses.packages.owned", { course: pickTitle(held, locale) })}</p>
        </div>
      ) : (
        <>
          {accountHasPhone ? null : (
            <Field label={t("courses.checkout.phoneLabel")} hint={t("courses.checkout.phoneHint")} error={phoneError ?? undefined} required>
              <TextInput
                id="package-checkout-phone"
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
            {t("courses.packages.buyFor", { amount: formatMoney(pays, locale) ?? "" })}
          </Button>
          <p className="text-meta text-muted">{t("courses.checkout.sslNote")}</p>
        </>
      )}
    </section>
  );
}

/** `/courses/packages/<id>/checkout/result?tran=`: where SSLCommerz sends the student back after paying for a package. */
export function CoursePackageResultPage({ packageId, tranId }: { packageId: string; tranId: string }) {
  const { t, locale } = useLocale();
  const order = useLmsPackageOrder(tranId);
  const paid = order.data?.status === "SUCCEEDED";
  const payments = useMyLmsPayments(paid);
  return (
    <>
      <PageHeader title={t("courses.packages.resultTitle")} breadcrumbs={[{ label: t("courses.packages.back"), href: PACKAGES_HREF }, { label: t("courses.packages.resultTitle") }]} />
      {order.isPending ? (
        <Skeleton variant="card" count={2} />
      ) : !order.data ? (
        <ErrorState error={order.error} onRetry={() => void order.refetch()} />
      ) : paid ? (
        <section className="grid justify-items-center gap-3 rounded-card border border-ok/40 bg-card p-6 text-center">
          <CheckCircle2 aria-hidden="true" className="size-12 text-ok" />
          <h2 className="text-card-title font-bold">{t("courses.result.paid", { amount: formatMoney(order.data.amount, locale) ?? "" })}</h2>
          <p className="text-body">{pickTitle(order.data, locale)}</p>
          <div className="grid w-full max-w-xl gap-2 text-start">
            <p className="text-meta font-semibold text-muted">{t("courses.packages.resultCourses")}</p>
            <ul className="grid gap-2">
              {order.data.courses.map((line) => {
                const payment = payments.data?.find((p) => p.receiptNo === line.receiptNo);
                return (
                  <li key={line.courseId} className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border px-3 py-2">
                    <a href={coursePath(line.courseId)} className="font-medium text-text-accent underline-offset-2 hover:underline">
                      {pickTitle(line, locale)}
                    </a>
                    <span className="flex items-center gap-3 text-meta text-muted">
                      <span>{t("courses.result.receipt", { no: line.receiptNo })}</span>
                      {payment ? <ReceiptLink paymentId={payment.id} label={t("courses.result.receiptOpen")} size="sm" /> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button href="/my-courses">{t("courses.packages.toMine")}</Button>
            <Button variant="secondary" href="/account/payments">{t("courses.result.payments")}</Button>
          </div>
        </section>
      ) : order.data.status === "INITIATED" ? (
        <section className="grid justify-items-center gap-3 rounded-card border border-border bg-card p-6 text-center">
          <p className="text-body">{t("courses.packages.pending")}</p>
          <Button variant="secondary" onClick={() => void order.refetch()}>{t("common.actions.retry")}</Button>
        </section>
      ) : (
        <section className="grid justify-items-center gap-3 rounded-card border border-danger/40 bg-card p-6 text-center">
          <CircleAlert aria-hidden="true" className="size-12 text-danger" />
          <h2 className="text-card-title font-bold">{t("courses.result.failed")}</h2>
          <p className="text-body text-muted">{t("courses.result.failedBody")}</p>
          <Button href={coursePackagePath(packageId)}>{t("courses.packages.backToPackage")}</Button>
        </section>
      )}
    </>
  );
}
