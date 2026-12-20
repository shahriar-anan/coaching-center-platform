"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { IconButton } from "@/components/ui/icon-button";
import { useLocale } from "@/i18n/locale-context";
import { shopSrc } from "@/lib/api/shop/client";
import type { BannerView, BookCard } from "@/lib/api/shop/types";
import { BookCover } from "@/components/shop/kit/book-cover";
import { bookPath, titleOf, writerNames } from "@/components/shop/kit/shop-text";

/** How long one banner stays before the next one comes (manual arrows and dots work at any time). */
export const ADVANCE_MS = 7000;

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReduced(onChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => undefined;
  const query = window.matchMedia(REDUCED_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function reducedSnapshot(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(REDUCED_QUERY).matches;
}

/** True when the visitor asks for less motion. Banners then do not advance on their own. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReduced, reducedSnapshot, () => false);
}

const RING = "rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-band";

/** A banner's picture. With a link it opens the book, set or page (another site in a new tab); without one it is only a picture. */
function BannerPicture({ banner, eager }: { banner: BannerView; eager: boolean }) {
  const { locale } = useLocale();
  const title = titleOf(banner, locale);
  const picture = (
    // eslint-disable-next-line @next/next/no-img-element -- banners come from the API with their own size; next/image would need a loader.
    <img src={shopSrc(banner.imageUrl)} alt={title} loading={eager ? "eager" : "lazy"} className="size-full object-cover" />
  );
  const frame = "block size-full overflow-hidden rounded-card bg-on-band/10 shadow-elev-2";
  if (!banner.linkUrl) return <div className={frame}>{picture}</div>;
  if (banner.linkUrl.startsWith("/")) {
    return (
      <Link href={banner.linkUrl} className={cn(frame, RING, "fx-transition hover:brightness-105")}>
        {picture}
      </Link>
    );
  }
  return (
    <a href={banner.linkUrl} target="_blank" rel="noreferrer" className={cn(frame, RING, "fx-transition hover:brightness-105")}>
      {picture}
    </a>
  );
}

/**
 * The right side of the Library hero (PLAN K3): the admin's banner pictures, one at a time, with arrows and dots. It advances every
 * 7 s until the pointer is over it, focus is inside it, or the visitor pauses it; never under reduced motion. Only the shown picture is
 * in the page, so its link is the only one a keyboard reaches.
 */
export function HeroCarousel({ banners }: { banners: BannerView[] }) {
  const { t } = useLocale();
  const count = banners.length;
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pausedByUser, setPausedByUser] = useState(false);
  const reduced = useReducedMotion();
  const paused = hovered || focused || pausedByUser || reduced;

  useEffect(() => {
    if (count < 2 || paused) return;
    const id = window.setInterval(() => setIndex((current) => (current + 1) % count), ADVANCE_MS);
    return () => window.clearInterval(id);
  }, [count, paused]);

  if (count === 0) return null;
  const active = index % count;
  const banner = banners[active];
  const step = (delta: number) => setIndex((current) => (current + delta + count) % count);
  const control = "size-9 !text-on-band hover:bg-on-band/10 active:bg-on-band/20";

  return (
    <section
      aria-label={t("shopStore.home.hero.pictures")}
      aria-roledescription="carousel"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
      className="grid gap-1.5"
    >
      <div key={banner.id} className="aspect-[4/3] fx:animate-fade-in">
        <BannerPicture banner={banner} eager={active === 0} />
      </div>
      {count > 1 ? (
        <div className="flex items-center justify-between gap-1">
          <IconButton label={t("shopStore.home.hero.previous")} icon={<ChevronLeft aria-hidden="true" className="size-5" />} onClick={() => step(-1)} className={control} />
          <div className="flex items-center">
            {banners.map((item, position) => (
              <button
                key={item.id}
                type="button"
                aria-label={t("shopStore.home.hero.dot", { number: position + 1 })}
                aria-current={position === active ? "true" : undefined}
                onClick={() => setIndex(position)}
                className="grid size-8 place-items-center"
              >
                <span aria-hidden="true" className={cn("h-2 w-2 rounded-full bg-on-band/45 fx-transition duration-200", position === active && "w-5 bg-on-band")} />
              </button>
            ))}
            <IconButton
              label={pausedByUser ? t("shopStore.home.hero.play") : t("shopStore.home.hero.pause")}
              icon={pausedByUser ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
              onClick={() => setPausedByUser((value) => !value)}
              className={control}
            />
          </div>
          <IconButton label={t("shopStore.home.hero.next")} icon={<ChevronRight aria-hidden="true" className="size-5" />} onClick={() => step(1)} className={control} />
        </div>
      ) : null}
    </section>
  );
}

/** With no banners: the covers of up to three books from the home's first shelf, fanned out, each opening its book. */
export function HeroCovers({ books }: { books: BookCard[] }) {
  const { t, locale } = useLocale();
  const shown = books.slice(0, 3);
  if (shown.length === 0) return null;
  const place = shown.length === 1 ? ["z-10"] : shown.length === 2 ? ["-rotate-6 translate-x-3", "z-10 rotate-6 -translate-x-3"] : ["-rotate-8 translate-x-6", "z-10 -translate-y-2", "rotate-8 -translate-x-6"];
  return (
    <ul aria-label={t("shopStore.home.hero.pictures")} className="flex items-end justify-center">
      {shown.map((book, position) => (
        <li key={book.id} className={cn("w-24 shrink-0 drop-shadow-xl lg:w-28", place[position])}>
          <Link href={bookPath(book.id)} className={cn("block fx-transition duration-200 hover:-translate-y-1", RING)}>
            <BookCover src={book.coverUrl} title={book.title} writers={writerNames(book.writers, locale)} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
