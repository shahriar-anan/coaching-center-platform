"use client";

import Link from "next/link";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { titleOf } from "@/components/shop/kit/shop-text";
import { useLocale } from "@/i18n/locale-context";
import { bookParams } from "@/lib/api/shop/store";
import type { CategoryCount, TagCount } from "@/lib/api/shop/types";
import { formatNumber } from "@/lib/format";

/** The subjects as tiles with their book counts, and the "Useful for" exam tags as chips. Each one opens the browse page filtered. */
export function CategoryTiles({ categories, tags }: { categories: CategoryCount[]; tags: TagCount[] }) {
  const { t, locale } = useLocale();
  if (categories.length === 0 && tags.length === 0) return null;
  return (
    <div className="grid gap-5">
      {categories.length > 0 ? (
        <section aria-labelledby="shop-subjects" className="grid gap-3">
          <h2 id="shop-subjects" className="text-card-title font-extrabold text-text">
            {t("shopStore.home.categories")}
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {categories.map((category) => (
              <li key={category.id}>
                <Link
                  href={`/books/browse?${bookParams({ category: category.id }).toString()}`}
                  className={cn(
                    "grid min-h-16 content-center gap-1 rounded-card border border-border bg-card p-4 fx-transition duration-200",
                    fx.liftCard,
                    fx.borderAccent,
                  )}
                >
                  <span className="text-label font-bold text-text">{titleOf(category, locale)}</span>
                  <span className="text-meta text-muted">{t("shopStore.browse.count", { count: formatNumber(category.count, locale) })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {tags.length > 0 ? (
        <section aria-labelledby="shop-useful" className="grid gap-3">
          <h2 id="shop-useful" className="text-label font-bold text-text">
            {t("shopStore.home.useful")}
          </h2>
          <ul className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <li key={tag.id}>
                <Link
                  href={`/books/browse?${bookParams({ tag: tag.id }).toString()}`}
                  className="inline-flex min-h-11 items-center rounded-full border border-border-control bg-card px-4 text-meta font-semibold text-text fx-transition hover:border-accent hover:text-text-accent"
                >
                  {titleOf(tag, locale)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
