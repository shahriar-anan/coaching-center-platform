"use client";

import Link from "next/link";
import { ArrowRight, Boxes } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatMoney, formatNumber, pickText, pickTitle } from "@/lib/format";
import { useLmsPackages } from "@/lib/api/lms/hooks";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import type { LmsPackage } from "@/lib/api/lms/types";
import { PackageCard } from "@/components/ui/package/package-card";
import { assetSrc } from "@/components/lms/shared/lms-common";

export const coursePackagePath = (id: string) => `/courses/packages/${id}`;

/** A course package in a grid. It is the exam package card, so both kinds look alike wherever they sit. */
export function CoursePackageCard({ pack, highlightDiscount = false }: { pack: LmsPackage; highlightDiscount?: boolean }) {
  const { t, locale } = useLocale();
  const title = pickTitle(pack, locale);
  return (
    <PackageCard
      href={coursePackagePath(pack.id)}
      cover={pack.coverUrl ? assetSrc(pack.coverUrl) : null}
      type={null}
      title={title}
      summary={pickText({ ...pack }, "description", locale)}
      examCount={0}
      countLabel={t("courses.packages.courseCount", { count: formatNumber(pack.courses.length, locale) })}
      price={pack.pricing.price}
      pricing={pack.pricing}
      highlightDiscount={highlightDiscount}
    />
  );
}

/**
 * The course packages of a category (its subcategories count too), as a grid above the category's courses. Nothing shows when
 * there is none.
 */
export function CategoryPackages({ categoryId }: { categoryId: string }) {
  const { t } = useLocale();
  const packages = useLmsPackages({ category: categoryId });
  const rows = packages.data ?? [];
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="category-packages" className="mb-6 grid gap-3">
      <h2 id="category-packages" className="text-section font-bold">{t("courses.packages.categoryHeading")}</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((pack) => (
          <li key={pack.id} className="min-w-0">
            <CoursePackageCard pack={pack} highlightDiscount />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * On a course page: the packages that hold this course, each with what it costs and what it saves, so a student can take the
 * course with others for less. Hidden once the student holds the course, and when no package holds it.
 */
export function CoursePackagesBlock({ courseId }: { courseId: string }) {
  const { t, locale } = useLocale();
  const packages = useLmsPackages({ course: courseId });
  const rows = packages.data ?? [];
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="course-in-packages" className="grid gap-3 rounded-card border border-accent/40 bg-accent/5 p-4">
      <div className="grid gap-0.5">
        <h2 id="course-in-packages" className="flex items-center gap-2 text-card-title font-bold">
          <Boxes aria-hidden="true" className="size-5 text-text-accent" />
          {t("courses.packages.inPackages")}
        </h2>
        <p className="text-meta text-muted">{t("courses.packages.inPackagesBody")}</p>
      </div>
      <ul className="grid gap-2">
        {rows.map((pack) => {
          const pays = pack.pricing.effectivePrice ?? pack.pricing.price ?? 0;
          const saving = pack.worth - pays;
          return (
            <li key={pack.id}>
              <Link
                href={coursePackagePath(pack.id)}
                className={cn("group flex flex-wrap items-center gap-x-4 gap-y-1 rounded-control border border-border bg-card px-3 py-2.5 fx-transition hover:border-accent", fx.press)}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-text group-hover:text-text-accent">{pickTitle(pack, locale)}</span>
                  <span className="block text-meta text-muted">
                    {pack.courses.map((course) => pickTitle(course, locale)).join(" + ")}
                  </span>
                </span>
                <span className="grid justify-items-end text-end">
                  <span className="font-bold tabular-nums">{formatMoney(pays, locale)}</span>
                  {saving > 0 ? (
                    <span className="text-meta font-semibold text-ok">{t("courses.packages.saving", { amount: formatMoney(saving, locale) ?? "" })}</span>
                  ) : null}
                </span>
                <ArrowRight aria-hidden="true" className={cn("size-4 shrink-0 text-text-accent", fx.arrowSlide)} />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
