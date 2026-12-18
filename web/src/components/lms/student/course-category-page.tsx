"use client";

import { useLocale } from "@/i18n/locale-context";
import { pickTitle } from "@/lib/format";
import { categoryChain, childrenOf, coursesCategoryHref } from "@/lib/api/lms/category-tree";
import { useLmsCategories, useLmsPackages } from "@/lib/api/lms/hooks";
import { ErrorState } from "@/components/ui/error-state";
import { NotFoundState } from "@/components/ui/not-found-state";
import { PageHeader } from "@/components/ui/page-header";
import { CategoryHeader } from "@/components/ui/category-header";
import { SectionHeading } from "@/components/ui/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { CategoryCard } from "./courses-door-page";
import { CategoryCourses } from "./course-category-courses";
import { CategoryPackages } from "./course-package-card";

/**
 * `/courses/c/[categoryId]`: one course category. Breadcrumbs show the path from the Courses door, then its subcategory cards and the
 * courses of the category (the same layout as the exam category page).
 */
export function CourseCategoryPage({ categoryId }: { categoryId: string }) {
  const { t, locale } = useLocale();
  const categories = useLmsCategories();
  // Shares the cache with the packages section; a heading over the courses is drawn only when packages sit above them.
  const packages = useLmsPackages({ category: categoryId });
  const all = categories.data ?? [];
  const chain = categoryChain(all, categoryId);
  const home = { label: t("catalog.home"), href: "/" };
  const coursesCrumb = { label: t("courses.catalog.title"), href: "/courses" };

  if (categories.isPending) {
    return (
      <>
        <PageHeader title={t("courses.loading")} breadcrumbs={[home, coursesCrumb]} />
        <Skeleton variant="card" count={3} />
      </>
    );
  }
  if (categories.isError && !categories.data) {
    return (
      <>
        <PageHeader title={t("courses.catalog.title")} breadcrumbs={[home, coursesCrumb]} />
        <ErrorState error={categories.error} onRetry={() => void categories.refetch()} />
      </>
    );
  }
  if (!chain) {
    return (
      <>
        <PageHeader title={t("common.notFound.category")} breadcrumbs={[home, coursesCrumb]} />
        <NotFoundState
          title={t("common.notFound.category")}
          body={t("common.notFound.itemBody")}
          backHref="/courses"
          backLabel={t("courses.catalog.backToCourses")}
        />
      </>
    );
  }

  const node = chain[chain.length - 1];
  const children = childrenOf(all, node.id);
  const breadcrumbs = [
    home,
    coursesCrumb,
    ...chain.slice(0, -1).map((category) => ({ label: pickTitle(category, locale), href: coursesCategoryHref(category.id) })),
    { label: pickTitle(node, locale) },
  ];

  return (
    <>
      <CategoryHeader title={pickTitle(node, locale)} breadcrumbs={breadcrumbs} />
      {children.length > 0 ? (
        <section className="mb-6 grid gap-3">
          <SectionHeading id="subcategories-heading" className="mb-0">{t("courses.catalog.subcategories")}</SectionHeading>
          <div className="grid gap-4 sm:grid-cols-2">
            {children.map((child) => (
              <CategoryCard key={child.id} category={child} all={all} />
            ))}
          </div>
        </section>
      ) : null}
      <CategoryPackages categoryId={node.id} />
      {(packages.data ?? []).length > 0 ? <SectionHeading id="courses-heading">{t("courses.catalog.title")}</SectionHeading> : null}
      <CategoryCourses categoryId={node.id} hasChildren={children.length > 0} />
    </>
  );
}
