import Link from "next/link";
import { ArrowRight, CalendarDays, ClipboardList, Receipt, Trophy, type LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { batchDatesLine, batchFeeLine, batchName } from "@/components/public-admission/batch-parts";
import { usePublicBatches, type PublicBatch } from "@/lib/api/exam/public-admission";
import { offlineAdmissionEnabled } from "@/lib/config";
import { formatNumber } from "@/lib/format";
import { useLocale } from "@/i18n/locale-context";

/** At most this many batches beside the text; the rest are one click away on /admission. */
const BATCH_LIMIT = 3;

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** What a place in a batch gives the student, as My admission shows it after admission: routine, instalments, exams, results. */
const OFFERS: { key: string; icon: LucideIcon }[] = [
  { key: "Routine", icon: CalendarDays },
  { key: "Fee", icon: Receipt },
  { key: "Exams", icon: ClipboardList },
  { key: "Results", icon: Trophy },
];

/**
 * Offline admission on the homepage (12 Dec): a navy band, the hero's colour, so the classroom batches read apart from the online
 * sections around it. On the left, what a batch gives the student and the three steps to a place (choose and apply, the office
 * reviews and emails, then everything sits under Offline activities). On the right, the first few batches from the Admission page,
 * open ones first, each with Apply or "Admissions closed". Hidden while the offline admission switch is off.
 */
export function OfflineAdmission() {
  const { t } = useLocale();
  const batches = usePublicBatches(offlineAdmissionEnabled);
  if (!offlineAdmissionEnabled) {
    return null;
  }
  const steps = [t("landing.offlineStep1"), t("landing.offlineStep2"), t("landing.offlineStep3")];
  return (
    <section
      aria-labelledby="landing-offline"
      className="relative overflow-hidden bg-band bg-[linear-gradient(160deg,color-mix(in_oklab,var(--band)_86%,black)_0%,var(--band)_55%,color-mix(in_oklab,var(--band)_84%,#3b6cc4)_100%)] px-4 py-14 text-on-band md:py-20"
    >
      {/* The hero's courthouse arch again, as a faint gold outline at the start edge. Decorative. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 start-[-230px] h-[420px] w-[300px] rounded-t-full border-2 border-accent/15"
      />
      <div className="relative mx-auto grid max-w-6xl gap-10 items-start lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-14">
        <div>
          <h2 id="landing-offline" className="font-display text-[26px] font-extrabold leading-tight tracking-[-0.01em] md:text-[34px]">
            {t("landing.offlineTitle")}
          </h2>
          <p className="mt-3 max-w-2xl text-body text-on-band/80">{t("landing.offlineLead")}</p>

          <ul className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {OFFERS.map(({ key, icon: Icon }) => (
              <li key={key} className="flex gap-4">
                <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent ring-1 ring-accent/30">
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-bold">{t(`landing.offlineOffer${key}`)}</p>
                  <p className="mt-1 text-meta text-on-band/70">{t(`landing.offlineOffer${key}Body`)}</p>
                </div>
              </li>
            ))}
          </ul>

          <h3 className="mt-10 text-label font-bold text-on-band/90">{t("landing.offlineStepsTitle")}</h3>
          <ol className="mt-4 grid gap-3 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step} className="flex items-start gap-3 rounded-xl border border-on-band/15 bg-on-band/[0.04] p-4">
                <span
                  aria-hidden="true"
                  className="grid size-7 shrink-0 place-items-center rounded-full border border-accent/60 text-meta font-bold tabular-nums text-accent"
                >
                  <StepNumber n={index + 1} />
                </span>
                <p className="text-meta leading-relaxed text-on-band/85">
                  <span className="sr-only">{t("landing.stepNumber", { n: index + 1 })}: </span>
                  {step}
                </p>
              </li>
            ))}
          </ol>
        </div>

        <div>
          <div className="flex flex-col rounded-2xl bg-card p-5 text-text shadow-elev-3 md:p-6">
            <h3 className="text-card-title font-bold">{t("landing.offlineBatchesTitle")}</h3>
            <div className="mt-4">
              {batches.isPending ? (
                <Skeleton variant="rows" count={3} />
              ) : batches.isError || (batches.data ?? []).length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-5 text-body text-muted">{t("landing.offlineNone")}</p>
              ) : (
                <ul className="grid gap-3">
                  {(batches.data ?? []).slice(0, BATCH_LIMIT).map((batch) => (
                    <li key={batch.id}>
                      <BatchRow batch={batch} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Link
              href="/admission"
              className={cn(
                "group mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-band px-6 font-bold text-on-band fx-transition duration-200 hover:bg-band/90 dark:bg-accent dark:text-on-accent dark:hover:bg-accent/90",
                FOCUS,
              )}
            >
              {t("landing.offlineSeeAll")}
              <ArrowRight aria-hidden="true" className="size-4 fx-transition duration-200 fx:group-hover:translate-x-0.5 rtl:rotate-180" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The step's number in the page's language (১, ২, ৩ in Bangla). */
function StepNumber({ n }: { n: number }) {
  const { locale } = useLocale();
  return <>{formatNumber(n, locale)}</>;
}

/** One batch: its name and dates opening the batch page, the course fee, and Apply or "Admissions closed". */
function BatchRow({ batch }: { batch: PublicBatch }) {
  const { t, locale } = useLocale();
  const name = batchName(batch, locale);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border p-4 fx-transition duration-200 hover:border-accent">
      <div className="min-w-0 flex-1">
        <Link href={`/admission/batches/${batch.id}`} className={cn("line-clamp-2 font-bold leading-snug hover:text-text-accent", FOCUS)}>
          {name}
        </Link>
        <p className="mt-1 text-meta tabular-nums text-muted">{batchDatesLine(batch, locale, t)}</p>
        <p className="mt-1 text-meta font-semibold tabular-nums">{batchFeeLine(batch, locale, t)}</p>
      </div>
      {batch.admissionsOpen ? (
        <Link
          href={`/admission/apply/${batch.id}`}
          aria-label={t("landing.offlineApplyFor", { batch: name })}
          className={cn("inline-flex min-h-10 items-center rounded-full bg-accent px-4 text-meta font-bold text-on-accent fx-transition hover:brightness-105", FOCUS)}
        >
          {t("publicAdmission.card.apply")}
        </Link>
      ) : (
        <span className="text-meta font-semibold text-muted">{t("publicAdmission.card.closed")}</span>
      )}
    </div>
  );
}
