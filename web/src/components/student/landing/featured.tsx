import { useState } from "react";
import Link from "next/link";
import { segmentClasses, segmentGroupClasses } from "@/components/ui/segmented-control";
import { coursesEnabled } from "@/lib/config";
import { useLmsPackages } from "@/lib/api/lms/hooks";
import { CoursePackageCard } from "@/components/lms/student/course-package-card";
import { Skeleton } from "@/components/ui/skeleton";
import { PackageCard } from "@/components/ui/package/package-card";
import { coverSrc } from "@/components/ui/package/package-cover";
import { featuredModuleIds } from "@/content/site-info";
import { useCategoryTree } from "@/lib/api/exam/catalog";
import { pickText, pickTitle } from "@/lib/format";
import { firstLine } from "@/components/student/catalog/catalog-helpers";
import { useLocale } from "@/i18n/locale-context";
import { featuredModules } from "@/components/student/landing/landing-data";
import { SEE_ALL_LINK, Section } from "@/components/student/landing/section";

type Kind = "exam" | "course";

/** Exam packages / Course packages, beside "See all". Pressed state is announced with aria-pressed. */
function KindSwitch({ value, onChange }: { value: Kind; onChange: (next: Kind) => void }) {
  const { t } = useLocale();
  const kinds: { value: Kind; key: string }[] = [
    { value: "exam", key: "landing.packagesExam" },
    { value: "course", key: "landing.packagesCourse" },
  ];
  return (
    <div role="group" aria-label={t("landing.packagesKindLabel")} className={segmentGroupClasses}>
      {kinds.map((kind) => (
        <button key={kind.value} type="button" aria-pressed={kind.value === value} onClick={() => onChange(kind.value)} className={segmentClasses(kind.value === value)}>
          {t(kind.key)}
        </button>
      ))}
    </div>
  );
}

/**
 * The featured packages as package cards, each with its cover, summary and price: up to two rows of four on a wide screen. A
 * package on discount gets a gold edge and a "% off" tag so it stands out. While courses are on and a course package is published,
 * a switch shows the course packages instead, and "See all" opens the matching list.
 */
export function Featured() {
  const { t, locale } = useLocale();
  const [chosen, setChosen] = useState<Kind>("exam");
  const { data, isPending } = useCategoryTree(null);
  // Runs before any return so the hook order never changes; disabled while courses are off.
  const coursePacks = useLmsPackages({}, coursesEnabled);
  const title = t("landing.packagesTitle");
  const examCards = isPending ? [] : featuredModules(data ?? [], featuredModuleIds, 8);
  const courseCards = coursesEnabled ? (coursePacks.data ?? []).slice(0, 8) : [];
  const both = examCards.length > 0 && courseCards.length > 0;
  // With one kind only, that kind shows and the switch is not drawn.
  const kind: Kind = both ? chosen : courseCards.length > 0 && examCards.length === 0 && !isPending ? "course" : "exam";
  const subtitle = t(kind === "course" ? "landing.packagesSubtitleCourse" : "landing.packagesSubtitle");
  const action = (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
      {both ? <KindSwitch value={kind} onChange={setChosen} /> : null}
      <Link href={kind === "course" ? "/packages?kind=course" : "/packages"} className={SEE_ALL_LINK}>
        {t("landing.seeAll")}
      </Link>
    </div>
  );

  if (isPending) {
    return (
      <Section id="landing-packages" title={title} subtitle={subtitle} action={action} tone="surface" align="center">
        <Skeleton variant="card" count={2} />
      </Section>
    );
  }
  if (examCards.length === 0 && courseCards.length === 0) return null;

  if (kind === "course") {
    return (
      <Section id="landing-packages" title={title} subtitle={subtitle} action={action} tone="surface" align="center">
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {courseCards.map((pack) => (
            <li key={pack.id} className="min-w-0">
              <CoursePackageCard pack={pack} highlightDiscount />
            </li>
          ))}
        </ul>
      </Section>
    );
  }
  const cards = examCards;

  // One column on phones, two from 640 px, four from 1024 px; the cards start at the left edge, under the heading.
  return (
    <Section id="landing-packages" title={title} subtitle={subtitle} action={action} tone="surface" align="center">
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const type = card.mcq && card.mcq > 0 ? "MCQ" : "WRITTEN";
          const examCount = (card.mcq ?? 0) + (card.written ?? 0);
          const summary = firstLine(pickText({ ...card.module }, "description", locale));
          return (
            <li key={card.module.id} className="min-w-0">
              <PackageCard
                href={card.href}
                cover={coverSrc(card.module.coverUrl)}
                type={type}
                title={pickTitle(card.module, locale)}
                summary={summary || null}
                examCount={examCount}
                price={card.module.price ?? null}
                pricing={card.module.pricing}
                highlightDiscount
              />
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
