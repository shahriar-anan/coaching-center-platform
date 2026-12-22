"use client";

import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Award } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { fx } from "@/components/ui/fx";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { STORY_TRACKS, useSuccessStories, type PublicStory, type StoryTrack } from "@/lib/api/content/success-stories";
import { StoryCard, StoryDialog, yearText } from "@/components/content/stories/story-parts";

/**
 * Every published story (/success-stories, 23 Dec 2026): a short navy band with the title and the tallies, then separate track
 * pills (the homepage course filter's style), then the cards grouped by result year, newest first. The track and the open story
 * live in the URL (`?track=BJS&story=<id>`), so a story can be shared.
 */
export function StoriesPage() {
  const { t, locale } = useLocale();
  const query = useSuccessStories();
  const router = useRouter();
  const pathname = usePathname() ?? "/success-stories";
  const params = useSearchParams();
  const trackParam = params?.get("track") ?? "";
  const track = (STORY_TRACKS as string[]).includes(trackParam) ? (trackParam as StoryTrack) : null;
  const openId = params?.get("story") ?? null;
  const stories = useMemo(() => query.data ?? [], [query.data]);

  const setParam = (key: "track" | "story", value: string | null) => {
    const next = new URLSearchParams(params?.toString() ?? "");
    if (value) next.set(key, value);
    else next.delete(key);
    const search = next.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  };

  const tracks = STORY_TRACKS.filter((value) => stories.some((story) => story.track === value));
  const shown = track ? stories.filter((story) => story.track === track) : stories;
  const groups = useMemo(() => {
    const byYear = new Map<number, PublicStory[]>();
    for (const story of shown) {
      const year = story.resultYear ?? 0;
      byYear.set(year, [...(byYear.get(year) ?? []), story]);
    }
    return [...byYear.entries()].sort(([a], [b]) => (a === 0 ? 1 : b === 0 ? -1 : b - a));
  }, [shown]);
  const ordered = groups.flatMap(([, list]) => list);
  const judges = stories.filter((story) => story.track === "BJS").length;
  const advocates = stories.filter((story) => story.track === "BAR").length;

  return (
    <div>
      <section
        aria-labelledby="stories-title"
        className="bg-band bg-[linear-gradient(170deg,color-mix(in_oklab,var(--band)_88%,black)_0%,var(--band)_55%,color-mix(in_oklab,var(--band)_82%,#3b6cc4)_100%)] px-4 py-12 text-on-band md:py-16"
      >
        <div className="mx-auto flex max-w-6xl flex-col items-center text-center">
          <p className="inline-flex items-center gap-2 text-label font-bold text-accent">
            <Award aria-hidden="true" className="size-5" />
            {t("successStories.eyebrow")}
          </p>
          <h1 id="stories-title" className="mt-2 font-display text-[30px] font-extrabold leading-tight md:text-[40px]">
            {t("successStories.title")}
          </h1>
          <p className="mt-3 max-w-2xl text-body text-on-band/80">{t("successStories.page.lead")}</p>
          {judges || advocates ? (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {judges ? (
                <span className="rounded-full border border-on-band/25 bg-on-band/[0.06] px-5 py-2 text-label font-bold">
                  <span className="text-accent tabular-nums">{formatNumber(judges, locale)}+</span> {t("successStories.track.BJS")}
                </span>
              ) : null}
              {advocates ? (
                <span className="rounded-full border border-on-band/25 bg-on-band/[0.06] px-5 py-2 text-label font-bold">
                  <span className="text-accent tabular-nums">{formatNumber(advocates, locale)}+</span> {t("successStories.track.BAR")}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 pt-8 pb-14">
        {query.isPending ? (
          <Skeleton variant="rows" count={4} />
        ) : query.isError ? (
          <ErrorState onRetry={() => void query.refetch()} error={query.error} />
        ) : stories.length === 0 ? (
          <EmptyState
            title={t("successStories.page.empty")}
            body={t("successStories.page.emptyBody")}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button href="/courses" prefetch={false} variant="secondary">
                  {t("successStories.page.browseCourses")}
                </Button>
                <Button href="/mcq" prefetch={false} variant="secondary">
                  {t("successStories.page.browseExams")}
                </Button>
              </div>
            }
          />
        ) : (
          <>
            {tracks.length > 1 ? (
              <div role="group" aria-label={t("successStories.filter.label")} className="flex flex-wrap justify-center gap-2">
                {[null, ...tracks].map((value) => {
                  const on = value === track;
                  return (
                    <button
                      key={value ?? "all"}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setParam("track", value)}
                      className={cn(
                        "inline-flex min-h-11 items-center rounded-full border px-5 text-label font-semibold",
                        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                        fx.transition,
                        on ? "border-action bg-action text-on-action" : "border-border bg-card text-text hover:border-accent",
                      )}
                    >
                      {value ? t(`successStories.filter.${value}`) : t("successStories.filter.all")}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {shown.length === 0 ? (
              <p className="mt-10 text-center text-body text-muted">{t("successStories.page.noMatch")}</p>
            ) : (
              groups.map(([year, list]) => (
                <section key={year} aria-labelledby={`stories-year-${year}`} className="mt-10">
                  <h2 id={`stories-year-${year}`} className="flex items-center gap-3 text-section font-extrabold">
                    {year ? yearText(year, locale) : t("successStories.page.yearLess")}
                    <span aria-hidden="true" className="h-px flex-1 bg-border" />
                  </h2>
                  <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {list.map((story) => (
                      <li key={story.id}>
                        <StoryCard story={story} onOpen={(item) => setParam("story", item.id)} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            )}
          </>
        )}
      </div>

      <StoryDialog list={ordered} openId={openId} onOpenId={(id) => setParam("story", id)} />
    </div>
  );
}
