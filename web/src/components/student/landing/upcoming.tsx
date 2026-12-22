import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { examPath } from "@/components/student/catalog/catalog-helpers";
import { priceLabel, pricingOf } from "@/components/student/catalog/price-view";
import { TypePill } from "@/components/student/catalog/status-pill";
import { useUpcomingExams, type UpcomingExam } from "@/lib/api/exam/catalog";
import { formatDate, formatMoney, formatNumber, formatTime, pickTitle } from "@/lib/format";
import { useServerNow } from "@/lib/time/clock";
import { useLocale, type Locale } from "@/i18n/locale-context";
import { daysUntil, nextExams } from "@/components/student/landing/landing-data";
import { Section } from "@/components/student/landing/section";

/** The day, month and year of an exam's date, split out of the full date so each can be set on its own. */
function dateParts(iso: string, locale: Locale) {
  const words = formatDate(iso, locale, { year: "always" }).split(" ");
  const year = words.pop() ?? "";
  const [day = "", ...month] = words;
  return { day, month: month.join(" "), year };
}

/** The Bangla month names and their three-letter English form, which a phone shows in both languages. */
const SHORT_MONTHS: Record<string, string> = {
  জানুয়ারি: "Jan",
  ফেব্রুয়ারি: "Feb",
  মার্চ: "Mar",
  এপ্রিল: "Apr",
  মে: "May",
  জুন: "Jun",
  জুলাই: "Jul",
  আগস্ট: "Aug",
  সেপ্টেম্বর: "Sep",
  অক্টোবর: "Oct",
  নভেম্বর: "Nov",
  ডিসেম্বর: "Dec",
};

/** The month in full from md up, and as "Nov" on a phone, in English and Bangla alike, where the full name does not fit its block. */
function MonthText({ month }: { month: string }) {
  const { locale } = useLocale();
  const short = locale === "bn" ? (SHORT_MONTHS[month] ?? month) : month.slice(0, 3);
  return (
    <>
      <span className="md:hidden">{short}</span>
      <span className="hidden md:inline">{month}</span>
    </>
  );
}

/** The price the order charges, or "Free"; a sentence when the exam has no price of its own. */
function ExamPrice({ exam }: { exam: UpcomingExam }) {
  const { t, locale } = useLocale();
  const label = priceLabel(pricingOf(exam.pricing, exam.price));
  if (label.kind === "free") {
    return <span className="text-label font-bold">{t("catalog.price.free")}</span>;
  }
  if (label.kind === "moduleOnly") {
    return <span className="text-meta text-muted">{t("catalog.price.moduleOnly")}</span>;
  }
  const amount = label.kind === "price" ? label.amount : label.kind === "discounted" ? label.effective : null;
  return (
    <span className="text-card-title font-extrabold tabular-nums">
      {formatMoney(amount, locale) ?? t("catalog.priceNotSet")}
    </span>
  );
}

/**
 * The soonest exam, opened out at the top of the list: a gold rail at the start, the date, the relative day, the type and time,
 * the title, the package, the price and a button to the exam. The date sits beside the text on every width.
 */
function Spotlight({ exam, liveAt, now }: { exam: UpcomingExam; liveAt: string; now: number }) {
  const { t, locale } = useLocale();
  const date = dateParts(liveAt, locale);
  const packageName = pickTitle({ titleEn: exam.moduleTitleEn ?? "", titleBn: exam.moduleTitleBn ?? "" }, locale);
  const days = daysUntil(liveAt, now);
  let relative: string | null = null;
  if (Date.parse(liveAt) <= now && (!exam.endAt || Date.parse(exam.endAt) > now)) {
    relative = t("landing.nextExamLive");
  } else if (days === 0) {
    relative = t("catalog.routine.today");
  } else if (days === 1) {
    relative = t("catalog.routine.tomorrow");
  } else if (days > 1) {
    relative = t("landing.upcomingInDays", { count: formatNumber(days, locale) });
  }

  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-4 border-s-4 border-accent bg-accent/5 p-5 md:grid-cols-[6rem_1fr_auto] md:items-center md:gap-x-8 md:p-6">
      <div className="grid w-16 text-center md:w-24">
        <span className="font-display text-[30px] font-extrabold leading-none tabular-nums md:text-[40px]">{date.day}</span>
        <span className="mt-1 text-label font-bold text-text-accent">
          <MonthText month={date.month} />
        </span>
        <span className="text-meta tabular-nums text-muted">{date.year}</span>
      </div>
      <div className="grid min-w-0 gap-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-meta">
          {relative ? <span className="font-bold text-text-accent">{relative}</span> : null}
          <TypePill type={exam.examType} />
          <span className="tabular-nums text-muted">{formatTime(liveAt, locale)}</span>
        </div>
        <h3 className="text-card-title font-extrabold leading-snug md:text-lg">{pickTitle(exam, locale)}</h3>
        {packageName ? <p className="line-clamp-1 text-meta text-muted md:text-body">{packageName}</p> : null}
      </div>
      <div className="col-span-2 flex flex-wrap items-center justify-between gap-3 md:col-span-1 md:grid md:justify-items-end">
        <ExamPrice exam={exam} />
        <Link
          href={examPath(exam.id)}
          prefetch
          className="inline-flex min-h-11 items-center rounded-control bg-action px-5 text-label font-bold text-on-action fx-transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {t("landing.upcomingView")}
        </Link>
      </div>
    </div>
  );
}

/** One later exam in the list: the day and month, the type and time, the title, and a chevron, all in one link. */
function NextRow({ exam }: { exam: UpcomingExam }) {
  const { locale } = useLocale();
  const date = exam.liveAt ? dateParts(exam.liveAt, locale) : null;
  return (
    <Link
      href={examPath(exam.id)}
      prefetch
      className="group grid grid-cols-[auto_1fr_auto] items-center gap-x-5 px-5 py-4 fx-transition hover:bg-bg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent md:grid-cols-[6rem_1fr_auto] md:gap-x-8 md:px-7"
    >
      <span className="grid w-16 text-center md:w-24">
        {date ? (
          <>
            <span className="text-2xl font-extrabold leading-none tabular-nums">{date.day}</span>
            <span className="mt-1 text-meta font-bold text-muted">
              <MonthText month={date.month} />
            </span>
          </>
        ) : null}
      </span>
      <span className="grid min-w-0 gap-1">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-muted">
          <TypePill type={exam.examType} />
          {exam.liveAt ? <span className="tabular-nums">{formatTime(exam.liveAt, locale)}</span> : null}
        </span>
        <span className="line-clamp-1 font-bold group-hover:text-text-accent">{pickTitle(exam, locale)}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted fx-transition fx:group-hover:translate-x-0.5" />
    </Link>
  );
}

/**
 * The next live exams across both types, three in all, as one ruled list like a court's cause list: the soonest opened out at the
 * top, the next two under it.
 * Hidden when there are none.
 */
export function Upcoming() {
  const { t } = useLocale();
  const now = useServerNow(60_000);
  const mcq = useUpcomingExams("MCQ");
  const written = useUpcomingExams("WRITTEN");
  const title = t("landing.upcomingTitle");
  const subtitle = t("landing.upcomingSubtitle");

  if (mcq.isPending || written.isPending) {
    return (
      <Section id="landing-upcoming" title={title} subtitle={subtitle}>
        <Skeleton variant="card" count={2} />
      </Section>
    );
  }
  const [spotlight, ...rest] = nextExams([mcq.data ?? [], written.data ?? []], 3);
  if (!spotlight || !spotlight.liveAt) return null;

  return (
    <Section id="landing-upcoming" title={title} subtitle={subtitle}>
      <div className="overflow-hidden rounded-card border border-border bg-card">
        <Spotlight exam={spotlight} liveAt={spotlight.liveAt} now={now} />
        {rest.length > 0 ? (
          <ul className="divide-y divide-border border-t border-border">
            {rest.map((exam) => (
              <li key={`${exam.examType}-${exam.id}`}>
                <NextRow exam={exam} />
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Section>
  );
}
