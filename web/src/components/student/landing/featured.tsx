import Link from "next/link";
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

/**
 * The featured packages (modules) as package cards, each with its cover, summary and price: up to two rows of four on a wide
 * screen. A package on discount gets a gold edge and a "% off" tag so it stands out.
 */
export function Featured() {
  const { t, locale } = useLocale();
  const { data, isPending } = useCategoryTree(null);
  const title = t("landing.packagesTitle");
  const subtitle = t("landing.packagesSubtitle");
  const action = (
    <Link href="/packages" className={SEE_ALL_LINK}>
      {t("landing.seeAll")}
    </Link>
  );

  if (isPending) {
    return (
      <Section id="landing-packages" title={title} subtitle={subtitle} action={action}>
        <Skeleton variant="card" count={2} />
      </Section>
    );
  }
  const cards = featuredModules(data ?? [], featuredModuleIds, 8);
  if (cards.length === 0) return null;

  // One column on phones, two from 640 px, four from 1024 px; the cards start at the left edge, under the heading.
  return (
    <Section id="landing-packages" title={title} subtitle={subtitle} action={action}>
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
