import { useEffect, useRef, useState } from "react";
import { toBengaliDigits } from "@/lib/format";
import { useLocale } from "@/i18n/locale-context";
import { SITE_STATS_FALLBACK, useSiteStats } from "@/lib/api/exam/site-stats";

/** How long the figures take to count up, once, the first time the row is seen. */
const COUNT_MS = 1400;

/**
 * The figure shown for `target`: it counts up from zero the first time `ref` scrolls into view, then follows the target. With no
 * IntersectionObserver, or when the visitor prefers reduced motion, it is the target from the start.
 */
function useCountUp(target: number, ref: React.RefObject<HTMLElement | null>) {
  const [shown, setShown] = useState(target);
  const done = useRef(false);
  const latest = useRef(target);
  useEffect(() => {
    latest.current = target;
  }, [target]);

  useEffect(() => {
    const node = ref.current;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (!node || reduced || !("IntersectionObserver" in window) || done.current) return undefined;
    let frame = 0;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - start) / COUNT_MS);
        const eased = 1 - (1 - progress) ** 3;
        setShown(Math.round(latest.current * eased));
        if (progress < 1) frame = requestAnimationFrame(step);
        else done.current = true;
      };
      frame = requestAnimationFrame(step);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [ref]);

  // After the count, a new figure from the API shows as it is.
  useEffect(() => {
    if (done.current) setShown(target);
  }, [target]);

  return shown;
}

function Figure({ value, label, colour }: { value: number; label: string; colour: string }) {
  const { locale } = useLocale();
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useCountUp(value, ref);
  const digits = String(shown);
  return (
    <li className="flex flex-col items-center gap-2 px-3 py-4 text-center lg:py-1">
      <span ref={ref} className={`font-display text-[30px] font-extrabold leading-none tracking-[-0.01em] tabular-nums md:text-[34px] ${colour}`}>
        {/* No thousands separator, as on the old site: ১০০০+ */}
        {locale === "bn" ? toBengaliDigits(digits) : digits}
        <span className="ms-0.5 text-text">+</span>
      </span>
      <span className="text-meta font-bold text-text md:text-body">{label}</span>
    </li>
  );
}

/**
 * The figures, all counted by the API: students, live exams, live classes, courses, offline batches and instructors. They sit
 * on one card that floats over the lower edge of the navy hero, each figure in its own colour with a thin rule between them.
 * Until the counts load, or if they cannot be read, the fallback figures show for students and instructors; a figure the API
 * does not send is left out. The colours are Tailwind's own palette steps, which read on the card in both themes.
 */
export function Numbers() {
  const { t } = useLocale();
  const { data } = useSiteStats();
  const counts = data ?? SITE_STATS_FALLBACK;
  const all = [
    { label: t("landing.statsStudents"), figure: counts.students, colour: "text-text-accent" },
    { label: t("landing.statsLiveExams"), figure: counts.liveExams, colour: "text-text-accent" },
    { label: t("landing.statsLiveClasses"), figure: counts.liveClasses, colour: "text-text-accent" },
    { label: t("landing.statsCourses"), figure: counts.courses, colour: "text-text-accent" },
    { label: t("landing.statsOfflineBatches"), figure: counts.offlineBatches, colour: "text-text-accent" },
    { label: t("landing.statsMentors"), figure: counts.mentors, colour: "text-text-accent" },
  ];
  const stats = all.filter((stat): stat is { label: string; figure: number; colour: string } => stat.figure !== undefined);
  return (
    <section aria-label={t("landing.statsLabel")} className="relative z-10 -mt-24 bg-transparent px-4 md:-mt-28">
      <ul className="mx-auto grid max-w-6xl grid-cols-2 divide-border rounded-2xl border border-border bg-card px-3 py-4 shadow-elev-3 sm:grid-cols-3 md:px-6 md:py-7 lg:grid-cols-6 lg:divide-x">
        {stats.map((stat) => (
          <Figure key={stat.label} value={stat.figure} label={stat.label} colour={stat.colour} />
        ))}
      </ul>
    </section>
  );
}
