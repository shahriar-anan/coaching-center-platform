"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { IconButton } from "@/components/ui/icon-button";
import { useLocale } from "@/i18n/locale-context";
import { shopSrc } from "@/lib/api/shop/client";
import type { BannerView } from "@/lib/api/shop/types";
import { titleOf } from "@/components/shop/kit/shop-text";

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

/** Gold on the navy picture, in both themes (the primary button is navy in the light theme). */
const ACTION =
  "inline-flex min-h-11 items-center rounded-control bg-accent px-5 text-label font-bold text-on-accent fx-transition hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** The banner's own link: a page of this site is a router link, anything else a plain link in a new tab. */
function BannerAction({ href, label }: { href: string; label: string }) {
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={ACTION}>
        {label}
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noreferrer" className={ACTION}>
      {label}
    </a>
  );
}

/**
 * The home's hero: one banner at a time with manual arrows and dots. It advances every 7 s until the pointer is over it, focus is
 * inside it, or the visitor pauses it; it never advances under reduced motion. Only the shown banner is in the page, so its link is the
 * only one a keyboard reaches.
 */
export function HeroCarousel({ banners }: { banners: BannerView[] }) {
  const { t, locale } = useLocale();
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
  const title = titleOf(banner, locale);
  const subtitle = locale === "bn" ? banner.subtitleBn || banner.subtitleEn : banner.subtitleEn || banner.subtitleBn;
  const step = (delta: number) => setIndex((current) => (current + delta + count) % count);

  return (
    <section
      aria-label={t("shopStore.home.title")}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
      className="relative isolate min-h-64 overflow-hidden rounded-card bg-band text-on-band aspect-[4/3] sm:aspect-[21/8]"
    >
      <div key={banner.id} className="absolute inset-0 fx:animate-fade-in">
        {/* eslint-disable-next-line @next/next/no-img-element -- banners come from the API with their own size; next/image would need a loader. */}
        <img
          src={shopSrc(banner.imageUrl)}
          alt={title}
          loading={active === 0 ? "eager" : "lazy"}
          className="absolute inset-0 size-full object-cover"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-band via-band/60 to-band/10 sm:bg-gradient-to-r sm:from-band/90 sm:via-band/40 sm:to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex max-w-2xl flex-col gap-2 p-5 pb-16 sm:p-10 sm:pb-16">
          <p className="text-title font-extrabold leading-tight">{title}</p>
          {subtitle ? <p className="text-body text-on-band/90">{subtitle}</p> : null}
          {banner.linkUrl ? (
            <div className="pt-2">
              <BannerAction href={banner.linkUrl} label={t("shopStore.home.hero.shopNow")} />
            </div>
          ) : null}
        </div>
      </div>

      {count > 1 ? (
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-2">
          <div className="flex items-center gap-1">
            <IconButton
              label={t("shopStore.home.hero.previous")}
              icon={<ChevronLeft aria-hidden="true" className="size-6" />}
              onClick={() => step(-1)}
              className="text-on-band hover:bg-on-band/10 active:bg-on-band/20"
            />
            <IconButton
              label={t("shopStore.home.hero.next")}
              icon={<ChevronRight aria-hidden="true" className="size-6" />}
              onClick={() => step(1)}
              className="text-on-band hover:bg-on-band/10 active:bg-on-band/20"
            />
          </div>
          <div className="flex items-center gap-1">
            {banners.map((item, position) => (
              <button
                key={item.id}
                type="button"
                aria-label={t("shopStore.home.hero.dot", { number: position + 1 })}
                aria-current={position === active ? "true" : undefined}
                onClick={() => setIndex(position)}
                className="grid size-11 place-items-center"
              >
                <span
                  aria-hidden="true"
                  className={cn("h-2 w-2 rounded-full bg-on-band/50 fx-transition duration-200", position === active && "w-6 bg-on-band")}
                />
              </button>
            ))}
            <IconButton
              label={pausedByUser ? t("shopStore.home.hero.play") : t("shopStore.home.hero.pause")}
              icon={pausedByUser ? <Play aria-hidden="true" className="size-5" /> : <Pause aria-hidden="true" className="size-5" />}
              onClick={() => setPausedByUser((value) => !value)}
              className="text-on-band hover:bg-on-band/10 active:bg-on-band/20"
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}
