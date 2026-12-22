"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Award } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { useInView } from "@/components/student/landing/in-view";
import { useSuccessStories, type PublicStory } from "@/lib/api/content/success-stories";
import { StoryCard, StoryDialog } from "@/components/content/stories/story-parts";

/**
 * Success stories on the homepage (23 Dec 2026), in the site's own colours: a navy band like the hero and Offline, with the
 * light-blue band accent. Under the heading and its counting tallies sits a collage of short stories, each a small card with a
 * round photo, the name, the post and one line in the student's words, like the reviews wall but on the band. With six stories or
 * more the cards stand in drifting columns (three on wide screens, two on tablets, one on phones); hovering or focusing a column
 * stops it, and a click opens the whole story. Fewer stories, or reduced motion, show a still grid. The section is left out
 * while the list loads, when it fails and when nothing is published.
 */

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-band";

/** The fewest stories that make the drifting collage; fewer stand still in a grid. */
const DRIFT_MIN = 6;

/** A number that counts up once when it scrolls into view; the final number throughout with reduced motion. */
function CountUp({ value }: { value: number }) {
  const { locale } = useLocale();
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, 0.6);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!seen) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reduced) return;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / 1200);
      setShown(Math.round(value * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [seen, value]);
  return (
    <span ref={ref} className="tabular-nums">
      {formatNumber(shown, locale)}+
    </span>
  );
}

/**
 * One drifting column: the cards twice over, moved by half their height, so the loop has no seam. The second copy is hidden from
 * screen readers and the keyboard. `up` sets the direction; neighbouring columns go opposite ways at slightly different speeds.
 */
function Column({ stories, up, seconds, onOpen, className }: { stories: PublicStory[]; up: boolean; seconds: number; onOpen: (id: string) => void; className?: string }) {
  const list = (copy: boolean) => (
    <ul className="grid gap-5 pb-5" aria-hidden={copy || undefined} inert={copy || undefined}>
      {stories.map((story, at) => (
        <li key={`${copy ? "b" : "a"}-${at}`}>
          <StoryCard story={story} copy={copy} onOpen={(item) => onOpen(item.id)} focusClass={FOCUS} />
        </li>
      ))}
    </ul>
  );
  return (
    <div className={cn("group/col min-w-0", className)}>
      <div
        className="fx:animate-drift-up motion-reduce:animate-none group-hover/col:[animation-play-state:paused] group-focus-within/col:[animation-play-state:paused]"
        style={{ animationDuration: `${seconds}s`, animationDirection: up ? "normal" : "reverse" }}
      >
        {list(false)}
        <div className="motion-reduce:hidden">{list(true)}</div>
      </div>
    </div>
  );
}

/**
 * Deals the stories round the columns, then repeats each column's whole list until it is tall enough to drift without a gap.
 * Whole rounds only, so a card never sits right under itself (also where the list meets its drifting copy).
 */
function deal(stories: PublicStory[], columns: number, perColumn: number): PublicStory[][] {
  const out: PublicStory[][] = Array.from({ length: columns }, () => []);
  stories.forEach((story, at) => out[at % columns].push(story));
  return out.map((column) => {
    const source = column.length ? column : stories;
    const filled: PublicStory[] = [];
    while (filled.length < perColumn) filled.push(...source);
    return filled;
  });
}

export function SuccessStories() {
  const { t } = useLocale();
  const query = useSuccessStories();
  const [openId, setOpenId] = useState<string | null>(null);
  const stories = query.data ?? [];
  if (stories.length === 0) return null;
  const judges = stories.filter((story) => story.track === "BJS").length;
  const advocates = stories.filter((story) => story.track === "BAR").length;
  const drift = stories.length >= DRIFT_MIN;
  const [one, two, three] = deal(stories, 3, 4);

  return (
    <section
      aria-labelledby="landing-stories"
      className="relative overflow-hidden bg-band bg-[linear-gradient(170deg,color-mix(in_oklab,var(--band)_88%,black)_0%,var(--band)_55%,color-mix(in_oklab,var(--band)_82%,#3b6cc4)_100%)] px-4 py-14 text-on-band md:py-20"
    >
      {/* A soft light that wanders behind the collage. Decorative. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute start-1/2 top-1/3 size-[640px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(141_184_238/0.16),transparent)] fx:animate-spot-drift motion-reduce:animate-none"
      />
      <div className="relative mx-auto max-w-6xl">
        <div className="flex flex-col items-center text-center">
          <p className="inline-flex items-center gap-2 text-label font-bold text-accent">
            <Award aria-hidden="true" className="size-5" />
            {t("successStories.eyebrow")}
          </p>
          <h2 id="landing-stories" className="mt-2 font-display text-[28px] font-extrabold leading-tight tracking-[-0.01em] md:text-[36px]">
            {t("successStories.title")}
          </h2>
          <p className="mt-3 max-w-2xl text-body text-on-band/80">{t("successStories.subtitle")}</p>
          {judges || advocates ? (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {judges ? (
                <span className="rounded-full border border-on-band/25 bg-on-band/[0.06] px-5 py-2 text-label font-bold">
                  <span className="text-accent">
                    <CountUp value={judges} />
                  </span>{" "}
                  {t("successStories.track.BJS")}
                </span>
              ) : null}
              {advocates ? (
                <span className="rounded-full border border-on-band/25 bg-on-band/[0.06] px-5 py-2 text-label font-bold">
                  <span className="text-accent">
                    <CountUp value={advocates} />
                  </span>{" "}
                  {t("successStories.track.BAR")}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        {drift ? (
          // The collage: a fixed-height window with softly faded top and bottom edges, the columns drifting inside it. No scroll
          // bar: the window clips, and the motion does the moving.
          <div className="relative mt-10 grid h-[560px] gap-5 overflow-hidden mask-fade-y md:h-[620px] md:grid-cols-2 lg:grid-cols-3 motion-reduce:h-auto motion-reduce:[mask-image:none]">
            <Column stories={one} up seconds={46} onOpen={setOpenId} />
            <Column stories={two} up={false} seconds={54} onOpen={setOpenId} className="hidden md:block" />
            <Column stories={three} up seconds={50} onOpen={setOpenId} className="hidden lg:block" />
          </div>
        ) : (
          <ul className="mt-10 flex flex-wrap justify-center gap-5">
            {stories.map((story) => (
              <li key={story.id} className="w-full sm:w-[calc(50%-10px)] lg:w-[calc(33.333%-14px)]">
                <StoryCard story={story} onOpen={(item) => setOpenId(item.id)} focusClass={FOCUS} />
              </li>
            ))}
          </ul>
        )}

        <div className="mt-8 flex justify-center">
          <Link
            href="/success-stories"
            prefetch={false}
            className={cn("group inline-flex min-h-11 items-center gap-2 rounded-full border border-on-band/30 px-6 text-label font-bold hover:border-accent hover:text-accent", fx.transition, FOCUS)}
          >
            {t("successStories.seeAll")}
            <ArrowRight aria-hidden="true" className={cn("size-4 rtl:rotate-180", fx.arrowSlide)} />
          </Link>
        </div>
      </div>

      <StoryDialog list={stories} openId={openId} onOpenId={setOpenId} />
    </section>
  );
}
