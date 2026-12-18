"use client";

import { BookCard } from "@/components/shop/kit/book-card";
import { SetCard } from "@/components/shop/kit/set-card";
import { ShelfRow } from "@/components/shop/kit/shelf-row";
import { FREE_BOOKS, titleOf } from "@/components/shop/kit/shop-text";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/i18n/locale-context";
import { bookParams, useShopHome } from "@/lib/api/shop/store";
import type { BannerView, BookCard as BookCardData, TagCount } from "@/lib/api/shop/types";
import { CategoryTiles } from "./category-tiles";
import { DeliveryLine } from "./delivery-strip";
import { HeroCarousel, HeroCovers } from "./hero-carousel";
import { HomeFilter } from "./home-filter";
import { SearchBox } from "./search-box";

/**
 * The Library hero (PLAN K3): the title, one line, the search with "Browse All Books" and the "Useful for" chips, with "Free Books"
 * first. On the right, the admin's banner pictures; with none, the covers of the first shelf's books (on a laptop only).
 */
function StoreHero({ banners, tags, covers }: { banners: BannerView[]; tags: TagCount[]; covers: BookCardData[] }) {
  const { t, locale } = useLocale();
  const pictures = banners.length > 0 ? <HeroCarousel banners={banners} /> : covers.length > 0 ? <HeroCovers books={covers} /> : null;
  const chip =
    "inline-flex min-h-9 items-center rounded-full border border-on-band/30 px-3.5 text-meta font-semibold text-on-band fx-transition hover:border-on-band hover:bg-on-band/10";
  return (
    <section
      aria-labelledby="library-title"
      className={cn(
        "grid items-center gap-6 rounded-card bg-band bg-[linear-gradient(135deg,var(--band)_0%,color-mix(in_oklab,var(--band)_72%,#1e4c8a)_100%)] p-5 text-on-band sm:p-8",
        pictures && "md:grid-cols-[minmax(0,1fr)_16rem] lg:grid-cols-[minmax(0,1fr)_20rem]",
      )}
    >
      <div className="grid min-w-0 gap-4">
        <div className="grid gap-1.5">
          <h1 id="library-title" className="font-display text-[28px] font-extrabold leading-tight md:text-[34px]">
            {t("shopStore.home.title")}
          </h1>
          <p className="max-w-prose text-body text-on-band/85">{t("shopStore.home.lead")}</p>
        </div>
        <div className="grid gap-2">
          <SearchBox className="min-w-0 text-text" />
          <div className="flex gap-2">
            <Button variant="secondary" size="lg" href="/books/browse" className="flex-1 shrink-0 sm:flex-none">
              {t("shopStore.home.browseAll")}
            </Button>
            <HomeFilter />
          </div>
        </div>
        <ul aria-label={t("shopStore.home.useful")} className="flex flex-wrap items-center gap-2">
          <li>
            <Link href={FREE_BOOKS} className={chip}>
              {t("shopStore.home.freeBooks")}
            </Link>
          </li>
          {tags.map((tag) => (
            <li key={tag.id}>
              <Link href={`/books/browse?${bookParams({ tag: [tag.id] }).toString()}`} className={chip}>
                {titleOf(tag, locale)}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {pictures ? <div className={banners.length > 0 ? "" : "hidden md:block"}>{pictures}</div> : null}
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
 * The Library home (PLAN 3.1, K3): the hero with the search and the pictures, the delivery line, the subjects, then the sections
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
  const covers = data.sections.find((section) => (section.books ?? []).length > 0)?.books ?? [];

  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <StoreHero banners={data.banners} tags={data.tags} covers={covers} />
        <DeliveryLine info={data.info} />
        <CategoryTiles categories={data.categories} />
      </div>

      {data.sections.map((section, position) => {
        const tone = position % 2 === 1 ? "tint" : "plain";
        const title = titleOf(section, locale);
        const seeAll = section.seeAll ? `/books/browse?${section.seeAll}` : null;
        if (section.sets && section.sets.length > 0) {
          return (
            <ShelfRow key={section.id} title={title} seeAllHref={seeAll} tone={tone}>
              {section.sets.map((set) => (
                <SetCard key={set.id} set={set} />
              ))}
            </ShelfRow>
          );
        }
        return (
          <ShelfRow key={section.id} title={title} seeAllHref={seeAll} tone={tone}>
            {(section.books ?? []).map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </ShelfRow>
        );
      })}
    </div>
  );
}
