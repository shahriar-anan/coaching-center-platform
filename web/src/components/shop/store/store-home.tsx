"use client";

import { BookCard } from "@/components/shop/kit/book-card";
import { SetCard } from "@/components/shop/kit/set-card";
import { ShelfRow } from "@/components/shop/kit/shelf-row";
import { titleOf } from "@/components/shop/kit/shop-text";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/i18n/locale-context";
import { useShopHome } from "@/lib/api/shop/store";
import type { BannerView } from "@/lib/api/shop/types";
import { CategoryTiles } from "./category-tiles";
import { DeliveryStrip } from "./delivery-strip";
import { HeroCarousel } from "./hero-carousel";
import { SearchBox } from "./search-box";

/** With no banners the band carries the headline and the delivery promise; with banners it carries only the search. */
function SearchBand({ banners }: { banners: BannerView[] }) {
  const { t } = useLocale();
  return (
    <section aria-label={t("shopStore.search.label")} className="grid gap-4 rounded-card bg-band p-5 text-on-band sm:p-8">
      {banners.length === 0 ? (
        <div className="grid gap-2">
          <h2 className="text-title font-extrabold">{t("shopStore.home.hero.fallbackTitle")}</h2>
          <p className="max-w-prose text-body text-on-band/90">{t("shopStore.home.hero.fallbackBody")}</p>
        </div>
      ) : null}
      <SearchBox />
      {banners.length === 0 ? (
        <div>
          <Button variant="secondary" href="/books/browse">
            {t("shopStore.home.hero.shopNow")}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function HomeSkeleton() {
  return (
    <div className="grid gap-8">
      <Skeleton variant="card" height="h-40" />
      <Skeleton variant="rows" count={3} />
      <Skeleton variant="card" count={3} height="h-56" />
    </div>
  );
}

/**
 * The bookstore home (PLAN 3.1): the banner or the band, the search, the delivery strip, the subjects and exam tags, then the sections
 * the admin ordered. Each section is one row that scrolls sideways; "See all" opens the browse page with that section's filter.
 */
export function StoreHome() {
  const { t, locale } = useLocale();
  const home = useShopHome();

  if (home.isPending) return <HomeSkeleton />;
  if (home.isError) {
    return <ErrorState message={t("shopCommon.loadFailed")} error={home.error} onRetry={() => void home.refetch()} />;
  }
  const data = home.data;

  return (
    <div className="grid gap-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-title font-extrabold text-text">{t("shopStore.home.title")}</h1>
        <Button variant="ghost" href="/books/browse">
          {t("shopStore.home.browseAll")}
        </Button>
      </header>

      {data.banners.length > 0 ? <HeroCarousel banners={data.banners} /> : null}
      <SearchBand banners={data.banners} />
      <DeliveryStrip info={data.info} />
      <CategoryTiles categories={data.categories} tags={data.tags} />

      {data.sections.map((section) => {
        const title = titleOf(section, locale);
        const seeAll = section.seeAll ? `/books/browse?${section.seeAll}` : null;
        if (section.sets && section.sets.length > 0) {
          return (
            <ShelfRow key={section.id} title={title} seeAllHref={seeAll}>
              {section.sets.map((set) => (
                <SetCard key={set.id} set={set} />
              ))}
            </ShelfRow>
          );
        }
        return (
          <ShelfRow key={section.id} title={title} seeAllHref={seeAll}>
            {(section.books ?? []).map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </ShelfRow>
        );
      })}
    </div>
  );
}
