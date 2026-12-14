"use client";

import Link from "next/link";
import { useLocale } from "@/i18n/locale-context";
import { useFormat } from "@/lib/format/use-format";
import { dhakaParts } from "@/lib/format";
import { useServerNow } from "@/lib/time/clock";
import { useQueries } from "@tanstack/react-query";
import { moduleExamsQuery, useCategoryTree, type StaffExam } from "@/lib/api/exam/staff-catalog";
import { useParticipationRows, useParticipationSummary, useOpenOrderCount, type ParticipationRow } from "@/lib/api/exam/staff-home";
import { ExamStatusPill } from "@/components/staff/catalog/status-pill";
import { ArrowRight, ChevronRight } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { Tabs } from "@/components/ui/tabs";
import { useListParams } from "@/lib/url/list-params";
import { useRole } from "@/lib/auth/guards";
import { SubmissionBrowser } from "@/components/staff/marking/submission-browser";
import { PaymentsList } from "@/components/staff/ops/payments-list";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { shopEnabled } from "@/lib/config";
import { useStaffOrders } from "@/lib/api/shop/admin-orders";
import { shopCaps } from "@/components/shop/admin/orders/shop-caps";

const DAY_MS = 24 * 60 * 60 * 1000;
const AGENDA_DAYS = 14;

/** The Dhaka calendar day of an instant, as a key that sorts and compares. */
function dhakaDayKey(time: number): number {
  const parts = dhakaParts(new Date(time).toISOString());
  return parts.year * 10_000 + parts.month * 100 + parts.day;
}

/** The bookstore tile: how many book orders wait for a step. Shown only while the bookstore is on and the caller may handle orders. */
function BookstoreTile() {
  const { t } = useLocale();
  const { formatNumber } = useFormat();
  const orders = useStaffOrders({ status: "NEEDS_ACTION", page: 0 });
  const count = orders.data?.counts.NEEDS_ACTION ?? 0;
  return (
    <li>
      <Link
        href="/staff/bookstore/orders?status=NEEDS_ACTION"
        prefetch
        className={cn(
          "group flex h-full items-center justify-between gap-3 rounded-card border border-border bg-card p-4 text-text shadow-[var(--card-shadow)] fx-transition",
          fx.liftCardStaff,
          fx.borderAccent,
          fx.press,
        )}
      >
        <span className="min-w-0 flex-1">
          <p className="text-meta font-bold text-muted">{t("shopAdmin.home.tile.title")}</p>
          <p className="mt-1 text-section font-semibold tabular-nums">{formatNumber(count)}</p>
        </span>
        <ChevronRight aria-hidden="true" className={cn("size-5 shrink-0 text-muted", fx.arrowSlide)} />
      </Link>
    </li>
  );
}

/** Three cards: the two participation counts and the payments waiting at the gateway, and the bookstore tile when it is shown. */
function SummaryCards({ showPayments, showBookstore = false }: { showPayments: boolean; showBookstore?: boolean }) {
  const { t } = useLocale();
  const { formatNumber } = useFormat();
  const summary = useParticipationSummary();
  const open = useOpenOrderCount();

  if (summary.isPending) {
    return <Skeleton variant="card" count={showPayments ? 3 : 2} />;
  }
  if (summary.isError && !summary.data) {
    return <ErrorState onRetry={() => summary.refetch()} message={t("staffCatalog.home.summaryError")} error={summary.error} />;
  }

  const cards = [
    {
      key: "marking",
      label: t("staffCatalog.home.awaitingMarking"),
      value: summary.data?.awaitingMarking ?? 0,
      href: "/staff/participation?focus=mark",
    },
    {
      key: "publish",
      label: t("staffCatalog.home.awaitingPublish"),
      value: summary.data?.draftsAwaitingPublish ?? 0,
      href: "/staff/participation?focus=release",
    },
    ...(showPayments
      ? [
          {
            key: "payments",
            label: t("staffCatalog.home.paymentPending"),
            value: open.data ?? 0,
            href: "/staff/payments?status=INITIATED",
          },
        ]
      : []),
  ];

  const columns = cards.length + (showBookstore ? 1 : 0);
  const gridClass = columns >= 4 ? "sm:grid-cols-2 xl:grid-cols-4" : columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2";

  return (
    <ul className={`grid gap-3 ${gridClass}`}>
      {cards.map((card) => (
        <li key={card.key}>
          {/* A stat card is a link: it lifts 2 px, turns its border accent and presses, as the admin cards do. */}
          <Link
            href={card.href}
            prefetch
            className={cn(
              "group flex h-full items-center justify-between gap-3 rounded-card border border-border bg-card p-4 text-text shadow-[var(--card-shadow)] fx-transition",
              fx.liftCardStaff,
              fx.borderAccent,
              fx.press,
            )}
          >
            <span className="min-w-0 flex-1">
              <p className="text-meta font-bold text-muted">{card.label}</p>
              <p className="mt-1 text-section font-semibold tabular-nums">{formatNumber(card.value)}</p>
            </span>
            <ChevronRight aria-hidden="true" className={cn("size-5 shrink-0 text-muted", fx.arrowSlide)} />
          </Link>
        </li>
      ))}
      {showBookstore ? <BookstoreTile /> : null}
    </ul>
  );
}

/** Shown while the catalog has no category: the first three steps, each linked (first-run, U7). */
function FirstRun() {
  const { t } = useLocale();
  const steps = [
    { key: "category", label: t("staffCatalog.home.onboarding.category"), href: "/staff/categories/new" },
    { key: "module", label: t("staffCatalog.home.onboarding.module"), href: "/staff/modules/new" },
    { key: "exam", label: t("staffCatalog.home.onboarding.exam"), href: "/staff/exams?new=1" },
  ];
  return (
    <section aria-labelledby="first-run-heading" className="grid gap-3 rounded-card border border-border bg-card shadow-[var(--card-shadow)] p-5">
      <h2 id="first-run-heading" className="text-card-title font-semibold">
        {t("staffCatalog.home.onboarding.title")}
      </h2>
      <p className="text-meta text-muted">{t("staffCatalog.home.onboarding.body")}</p>
      <ol className="grid gap-3 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.key}>
            <Link href={step.href} prefetch className="grid h-full gap-1 rounded-card border border-border p-4 outline-none hover:bg-bg focus-visible:outline-accent">
              <span aria-hidden="true" className="text-meta tabular-nums text-muted">{index + 1}</span>
              <span className="text-label font-medium">{step.label}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** One exam in the agenda: time, title, module, type and how many sat it. */
function AgendaRow({ row, status }: { row: ParticipationRow; status: StaffExam["status"] | undefined }) {
  const { t, locale } = useLocale();
  const { formatNumber, formatTime } = useFormat();
  const moduleTitle = locale === "bn" ? row.moduleTitleBn : row.moduleTitleEn;
  const examTitle = locale === "bn" ? row.titleBn : row.titleEn;
  return (
    <li className="grid gap-1 border-b border-border py-3 last:border-0 sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:items-baseline sm:gap-4">
      <span className="text-meta tabular-nums text-muted">{row.liveAt ? formatTime(row.liveAt) : t("staffCatalog.dateNotSet")}</span>
      <span className="min-w-0">
        <span className="font-medium">{examTitle}</span>
        <span className="block text-meta text-muted">
          {row.moduleId ? `${moduleTitle} · ` : null}
          {t(`staffCatalog.examType.${row.examType}`)}
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-3 text-meta">
        {status ? <ExamStatusPill status={status} /> : null}
        <span className="tabular-nums">{t("staffCatalog.home.agenda.participants", { n: formatNumber(row.sitting) })}</span>
        {/* An exam in no package has no module page to open. */}
        {row.moduleId ? (
          <Link href={`/staff/modules/${row.moduleId}?tab=exams`} className="inline-flex min-h-11 items-center text-action hover:underline">
            {t("staffCatalog.home.openModule")}
          </Link>
        ) : null}
      </span>
    </li>
  );
}

/**
 * The next 14 days of dated exams across all modules, grouped by Dhaka day (UF6).
 * The participation rows have no exam status, so the status comes from each module's exam list,
 * read once per module that has an exam in the window.
 */
function Agenda({ rows, now }: { rows: ParticipationRow[]; now: number }) {
  const { t } = useLocale();
  const { formatDate } = useFormat();
  const today = dhakaDayKey(now);
  const end = now + AGENDA_DAYS * DAY_MS;
  const dated = rows
    .filter((row) => row.liveAt !== null && new Date(row.liveAt).getTime() >= now && new Date(row.liveAt).getTime() < end)
    .sort((a, b) => new Date(a.liveAt as string).getTime() - new Date(b.liveAt as string).getTime());

  const moduleIds = [...new Set(dated.flatMap((row) => (row.moduleId ? [row.moduleId] : [])))];
  const moduleExams = useQueries({ queries: moduleIds.map((moduleId) => moduleExamsQuery(moduleId)) });
  const statusByExam = new Map<string, StaffExam["status"]>();
  for (const result of moduleExams) {
    for (const exam of result.data?.content ?? []) {
      statusByExam.set(exam.id, exam.status);
    }
  }

  const groups = new Map<number, ParticipationRow[]>();
  for (const row of dated) {
    const key = dhakaDayKey(new Date(row.liveAt as string).getTime());
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  return (
    <section aria-labelledby="agenda-heading" className="grid gap-3">
      <h2 id="agenda-heading" className="text-card-title font-semibold">
        {t("staffCatalog.home.agenda.title")}
      </h2>
      {groups.size === 0 ? (
        <p className="rounded-card border border-border bg-card shadow-[var(--card-shadow)] p-4 text-meta text-muted">{t("staffCatalog.home.agenda.empty")}</p>
      ) : (
        [...groups.entries()].map(([key, list]) => (
          <div key={key} className="grid gap-1">
            <h3 className="text-label font-medium">
              {key === today ? t("staffCatalog.home.agenda.today") : formatDate(new Date(list[0].liveAt as string))}
            </h3>
            <ul className="rounded-card border border-border bg-card shadow-[var(--card-shadow)] px-4">
              {list.map((row) => (
                <AgendaRow key={row.examId} row={row} status={statusByExam.get(row.examId)} />
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

const shortcutClass =
  "group flex min-h-11 items-center justify-between gap-2 rounded-control border border-border-control bg-card px-4 text-label font-medium text-text hover:bg-bg";
const shortcutArrow = cn("size-4 shrink-0 text-muted", fx.arrowSlide);

/** The exams tab: the counts, the agenda of the next 14 days, and the quick actions. */
function ExamsTab({ isMasterAdmin }: { isMasterAdmin: boolean }) {
  const { t } = useLocale();
  const { role } = useRole();
  const now = useServerNow(60_000);
  const rows = useParticipationRows({ sort: "liveAt", size: 100 });

  return (
    <div className="grid gap-8">
      <SummaryCards showPayments showBookstore={shopEnabled && shopCaps(role).orders} />

      {/* The exam list is the main column; the shortcuts sit beside it on wide screens and below it on narrow ones. */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
        <div className="min-w-0">
          {rows.isPending ? (
            <Skeleton variant="rows" count={3} />
          ) : rows.isError && !rows.data ? (
            <ErrorState onRetry={() => rows.refetch()} message={t("staffCatalog.home.examsError")} error={rows.error} />
          ) : (
            <Agenda rows={rows.data?.content ?? []} now={now} />
          )}
        </div>

        <section aria-labelledby="quick-heading" className="grid gap-3">
          <h2 id="quick-heading" className="text-card-title font-semibold">
            {t("staffCatalog.home.quick.title")}
          </h2>
          <ul className="grid gap-2">
            <li>
              <Link href="/staff/modules/new" className={shortcutClass}>
                {t("staffCatalog.home.quick.newModule")}
                <ArrowRight aria-hidden="true" className={shortcutArrow} />
              </Link>
            </li>
            <li>
              <Link href="/staff/exams?new=1" className={shortcutClass}>
                {t("staffCatalog.home.quick.newExam")}
                <ArrowRight aria-hidden="true" className={shortcutArrow} />
              </Link>
            </li>
            <li>
              <Link href="/staff/payments" className={shortcutClass}>
                {t("staffCatalog.home.quick.payments")}
                <ArrowRight aria-hidden="true" className={shortcutArrow} />
              </Link>
            </li>
            <li>
              <Link href="/staff/students" className={shortcutClass}>
                {t("staffCatalog.home.quick.findStudent")}
                <ArrowRight aria-hidden="true" className={shortcutArrow} />
              </Link>
            </li>
          </ul>
          {!isMasterAdmin ? <p className="text-meta text-muted">{t("staffCatalog.home.quick.systemAdminNote")}</p> : null}
        </section>
      </div>
    </div>
  );
}

const TABS = ["exams", "submissions", "payments"] as const;
type HomeTab = (typeof TABS)[number];

/**
 * Master Admin and System Admin home: Exams (the counts, the agenda and the quick actions), Submitted answer sheets (the
 * Master Admin only) and Payment management. Each tab shows the same table as its own page. The tab is kept in the URL.
 * The first-run steps show above the tabs while the catalog is empty.
 */
export function AdminHome({ isMasterAdmin }: { isMasterAdmin: boolean }) {
  const { t } = useLocale();
  const { isSystemAdmin } = useRole();
  const categories = useCategoryTree();
  const [params, setParams] = useListParams({ tab: "exams" as string });
  const catalogEmpty = categories.isSuccess && categories.data.length === 0;
  // The System Admin has no submissions tab (the submissions are the Master Admin's and the teacher's work). A URL asking for it shows the exams tab.
  const shownTabs = TABS.filter((value) => value !== "submissions" || !isSystemAdmin);
  const tab: HomeTab = (shownTabs as readonly string[]).includes(params.tab) ? (params.tab as HomeTab) : "exams";

  return (
    <div className="grid gap-6">
      {catalogEmpty ? <FirstRun /> : null}

      <Tabs
        ariaLabel={t("staffCatalog.home.tabs.label")}
        value={tab}
        onChange={(next) => setParams({ tab: next })}
        tabs={[
          { value: "exams", label: t("staffCatalog.home.tabs.exams") },
          ...(isSystemAdmin ? [] : [{ value: "submissions", label: t("staffCatalog.home.tabs.submissions") }]),
          { value: "payments", label: t("staffCatalog.home.tabs.payments") },
        ]}
      />

      {tab === "exams" ? <ExamsTab isMasterAdmin={isMasterAdmin} /> : null}
      {tab === "submissions" ? <SubmissionBrowser embedded /> : null}
      {tab === "payments" ? <PaymentsList embedded /> : null}
    </div>
  );
}
