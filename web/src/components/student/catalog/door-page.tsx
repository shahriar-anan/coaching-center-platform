"use client";

import { useCategoryTree, type CategoryNode } from "@/lib/api/exam/catalog";
import { formatNumber, pickTitle } from "@/lib/format";
import { useLocale } from "@/i18n/locale-context";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { NotFoundState } from "@/components/ui/not-found-state";
import { PageHeader } from "@/components/ui/page-header";
import { CategoryHeader } from "@/components/ui/category-header";
import { SectionHeading } from "@/components/ui/section-heading";
import { Reveal } from "@/components/ui/reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { DoorDiscovery } from "./door-discovery";
import { CategoryExams, ComingSoonCard } from "./category-exams";
import {
  categoryPath,
  countBranchExams,
  countModules,
  doorLabelKey,
  doorPath,
  doorType,
  findCategoryPath,
  type Door,
} from "./catalog-helpers";

/**
 * The counts of a category, in one line: subcategories, then exams, then packages. A zero part is left out. A category
 * with nothing at all says "Coming soon" (Phase 4, A4).
 */
function categoryCountText(node: CategoryNode, { t, locale }: Pick<ReturnType<typeof useLocale>, "t" | "locale">): string {
  const modules = countModules(node);
  const exams = countBranchExams(node);
  const parts = [
    node.children?.length ? t(node.children.length === 1 ? "catalog.countCategoryOne" : "catalog.countCategories", { n: formatNumber(node.children.length, locale) }) : null,
    exams > 0 ? t(exams === 1 ? "catalog.countExamOne" : "catalog.countExams", { n: formatNumber(exams, locale) }) : null,
    modules > 0 ? t(modules === 1 ? "catalog.countModuleOne" : "catalog.countModules", { n: formatNumber(modules, locale) }) : null,
  ].filter((part): part is string => part !== null);
  return parts.length ? parts.join(" · ") : t("catalog.comingSoon");
}

function CategoryCard({ door, node }: { door: Door; node: CategoryNode }) {
  const { t, locale } = useLocale();
  return (
    <Card href={categoryPath(door, node.id)} className="h-full">
      <p className="text-card-title font-bold">{pickTitle(node, locale)}</p>
      <p className="text-body text-muted">{categoryCountText(node, { t, locale })}</p>
    </Card>
  );
}

/** `/mcq` and `/written` without a category, or a category page with one. */
export function DoorPage({ door, categoryId }: { door: Door; categoryId?: string }) {
  const { t, locale } = useLocale();
  const tree = useCategoryTree(doorType(door));
  const doorLabel = t(doorLabelKey(door));
  const doorTitle = t(door === "mcq" ? "catalog.doorTitleMcq" : "catalog.doorTitleWritten");

  if (tree.isPending) {
    return (
      <>
        <PageHeader title={doorTitle} breadcrumbs={[{ label: t("catalog.home"), href: "/" }, { label: doorLabel }]} band />
        <Skeleton variant="card" count={3} />
      </>
    );
  }
  if (tree.isError && !tree.data) {
    return (
      <>
        <PageHeader title={doorTitle} breadcrumbs={[{ label: t("catalog.home"), href: "/" }, { label: doorLabel }]} band />
        <ErrorState error={tree.error} onRetry={() => void tree.refetch()} />
      </>
    );
  }
  const roots = [...(tree.data ?? [])].sort((a, b) => a.position - b.position);

  if (!categoryId) {
    return (
      <>
        <PageHeader title={doorTitle} breadcrumbs={[{ label: t("catalog.home"), href: "/" }, { label: doorLabel }]} band />
        <DoorDiscovery
          door={door}
          categories={
            roots.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {roots.map((node, index) => (
                  <Reveal key={node.id} index={index} className="h-full">
                    <CategoryCard door={door} node={node} />
                  </Reveal>
                ))}
              </div>
            ) : (
              <ComingSoonCard />
            )
          }
        />
      </>
    );
  }

  const path = findCategoryPath(roots, categoryId);
  if (!path) {
    return (
      <>
        <PageHeader title={t("common.notFound.category")} breadcrumbs={[{ label: t("catalog.home"), href: "/" }, { label: doorLabel, href: doorPath(door) }]} />
        <NotFoundState
          title={t("common.notFound.category")}
          body={t("common.notFound.itemBody")}
          backHref={doorPath(door)}
          backLabel={t("catalog.backToDoor", { door: doorLabel })}
        />
      </>
    );
  }
  const node = path[path.length - 1];
  const children = [...(node.children ?? [])].sort((a, b) => a.position - b.position);
  const breadcrumbs = [
    { label: t("catalog.home"), href: "/" },
    { label: doorLabel, href: doorPath(door) },
    ...path.slice(0, -1).map((c) => ({ label: pickTitle(c, locale), href: categoryPath(door, c.id) })),
    { label: pickTitle(node, locale) },
  ];

  return (
    <>
      <CategoryHeader title={pickTitle(node, locale)} breadcrumbs={breadcrumbs} />
      {children.length > 0 ? (
        <section className="mb-6 grid gap-3">
          <SectionHeading id="subcategories-heading" className="mb-0">{t("catalog.categoryExams.subcategories")}</SectionHeading>
          <div className="grid gap-4 sm:grid-cols-2">
            {children.map((child) => (
              <CategoryCard key={child.id} door={door} node={child} />
            ))}
          </div>
        </section>
      ) : null}
      <CategoryExams categoryId={node.id} door={door} hasChildren={children.length > 0} />
    </>
  );
}
