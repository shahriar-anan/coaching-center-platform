"use client";

import Link from "next/link";
import { BookMarked } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { SectionHeading } from "@/components/ui/section-heading";
import { titleOf } from "@/components/shop/kit/shop-text";
import { useLocale } from "@/i18n/locale-context";
import { bookParams } from "@/lib/api/shop/store";
import type { CategoryCount } from "@/lib/api/shop/types";
import { formatNumber } from "@/lib/format";

/** The subjects as tiles with their book counts (PLAN K3). Each one opens the browse page filtered. The exam tags sit in the hero. */
export function CategoryTiles({ categories }: { categories: CategoryCount[] }) {
  const { t, locale } = useLocale();
  if (categories.length === 0) return null;
  return (
    <section aria-labelledby="shop-subjects" className="grid">
      <SectionHeading id="shop-subjects">{t("shopStore.home.categories")}</SectionHeading>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {categories.map((category) => (
          <li key={category.id}>
            <Link
              href={`/books/browse?${bookParams({ category: category.id }).toString()}`}
              className={cn("flex min-h-16 items-center gap-3 rounded-card border border-border bg-card p-3 sm:p-4 fx-transition duration-200", fx.liftCard, fx.borderAccent)}
            >
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-control bg-accent/12 text-text-accent">
                <BookMarked className="size-5" />
              </span>
              <span className="grid min-w-0 gap-0.5">
                <span className="text-label font-bold leading-snug text-text">{titleOf(category, locale)}</span>
                <span className="text-meta text-muted">
                  {category.count === 1 ? t("shopStore.browse.countOne") : t("shopStore.home.bookCount", { count: formatNumber(category.count, locale) })}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
