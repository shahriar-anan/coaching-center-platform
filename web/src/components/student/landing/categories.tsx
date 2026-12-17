import Link from "next/link";
import { useState } from "react";
import { ChevronRight, ListChecks, PenLine, type LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { segmentClasses, segmentGroupClasses } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney, formatNumber, pickTitle } from "@/lib/format";
import { useCategoryTree, type ExamType } from "@/lib/api/exam/catalog";
import { useLocale } from "@/i18n/locale-context";
import { categoryCards, type CategoryCard } from "@/components/student/landing/landing-data";
import { Section } from "@/components/student/landing/section";

/** The switch's label for each type, in the landing messages (the Bangla page's other type labels are English). */
const landingTypeKey = (type: ExamType) => (type === "MCQ" ? "landing.typeMcq" : "landing.typeWritten");

/**
 * The MCQ / Written switch under the section's title. Two options only (no "All"), so the cards always belong to one type.
 * Pressed state is announced with aria-pressed, and the buttons are keyboard reachable.
 */
function TypeSwitch({ value, onChange }: { value: ExamType; onChange: (next: ExamType) => void }) {
  const { t } = useLocale();
  const options: ExamType[] = ["MCQ", "WRITTEN"];
  return (
    <div role="group" aria-label={t("landing.typeSwitchLabel")} className={segmentGroupClasses}>
      {options.map((option) => {
        const active = option === value;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option)}
            className={segmentClasses(active)}
          >
            {t(landingTypeKey(option))}
          </button>
        );
      })}
    </div>
  );
}

/**
 * One category as a row: an icon on a navy tile, the title, the counts, the price line when there is one, and "Explore" with a
 * chevron. The whole row is one link. The exam and course sections both use it.
 */
export function CategoryRow({
  href,
  icon: Icon,
  title,
  counts,
  price,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  counts: string[];
  /** "From ৳500", "Free" or null; a free line is drawn in green. */
  price: { text: string; free: boolean } | null;
}) {
  const { t } = useLocale();
  return (
    <Link
      href={href}
      prefetch
      className="group flex h-full w-full items-center gap-4 rounded-card border border-transparent bg-inset p-4 shadow-elev-1 fx-transition duration-200 hover:border-accent hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:p-5 fx:hover:shadow-elev-1"
    >
      <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-control bg-band text-accent">
        <Icon className="size-6" />
      </span>
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="line-clamp-2 text-card-title font-bold leading-snug">{title}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-meta text-muted">
          {counts.map((part) => (
            <span key={part}>{part}</span>
          ))}
          {price ? <span className={cn("font-bold", price.free ? "text-ok-text" : "text-text-accent")}>{price.text}</span> : null}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1 text-label font-bold text-text-accent">
        <span className="sr-only sm:not-sr-only">{t("landing.categoryExplore")}</span>
        <ChevronRight aria-hidden="true" className="size-5 fx-transition fx:group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

/**
 * An exam category: the counts of exams and packages of the chosen type, and the lowest price of a single exam (packages have
 * their own section). With no priced exam but a free one, the line says "Free".
 */
function ExamCategoryCard({ card, type }: { card: CategoryCard; type: ExamType }) {
  const { t, locale } = useLocale();
  const money = formatMoney(card.fromPrice, locale);
  const count = (n: number, one: string, many: string) => t(n === 1 ? one : many, { n: formatNumber(n, locale) });
  // One count per kind that is not zero. A card only exists when at least one of the two is.
  const counts = [
    card.examCount > 0 ? count(card.examCount, "catalog.countExamOne", "catalog.countExams") : null,
    card.moduleCount > 0 ? count(card.moduleCount, "catalog.countModuleOne", "catalog.countModules") : null,
  ].filter((part): part is string => part !== null);
  const price = money
    ? { text: t("landing.categoryFrom", { price: money }), free: false }
    : card.hasFree
      ? { text: t("catalog.price.free"), free: true }
      : null;
  return (
    <CategoryRow
      href={card.href}
      icon={type === "MCQ" ? ListChecks : PenLine}
      title={pickTitle(card, locale)}
      counts={counts}
      price={price}
    />
  );
}

/**
 * The exam categories straight after the hero. A switch picks the type first (MCQ by default), then the cards are the top-level
 * categories of that type. Both trees are read, so the section can hide itself when neither type has a category.
 */
export function ExamCategories() {
  const { t } = useLocale();
  const [type, setType] = useState<ExamType>("MCQ");
  const mcq = useCategoryTree("MCQ");
  const written = useCategoryTree("WRITTEN");
  const chosen = type === "MCQ" ? mcq : written;
  const other = type === "MCQ" ? written : mcq;
  const otherType: ExamType = type === "MCQ" ? "WRITTEN" : "MCQ";
  const cards = categoryCards(chosen.data ?? [], type);
  const title = t("landing.examsTitle");
  const subtitle = t("landing.categoriesSubtitle");

  // Wait for the other type too when the chosen one is empty, so the section does not flash the empty line before it hides.
  if (chosen.isPending || (cards.length === 0 && other.isPending)) {
    return (
      <Section id="landing-exams" title={title} subtitle={subtitle} tone="surface" align="center" action={<TypeSwitch value={type} onChange={setType} />}>
        <Skeleton variant="card" count={2} />
      </Section>
    );
  }
  if (cards.length === 0 && categoryCards(other.data ?? [], otherType).length === 0) return null;

  return (
    <Section id="landing-exams" title={title} subtitle={subtitle} tone="surface" align="center" action={<TypeSwitch value={type} onChange={setType} />}>
      {cards.length === 0 ? (
        <p className="text-body text-muted">
          {t("landing.categoriesEmpty", { type: t(landingTypeKey(type)) })}
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {cards.map((card) => (
            <li key={card.id} className="flex">
              <ExamCategoryCard card={card} type={type} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
