"use client";

import { useState } from "react";
import { Award, ChevronLeft, ChevronRight, Quote } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { fx } from "@/components/ui/fx";
import { useLocale, type Locale } from "@/i18n/locale-context";
import { formatNumber, toBengaliDigits } from "@/lib/format";
import { apiUrl } from "@/lib/config";
import { storyText, type PublicStory } from "@/lib/api/content/success-stories";

/**
 * The pieces every success-story view shares (23 Dec 2026): the round photo, the small card of the homepage collage and the full
 * page, and the window with the whole story. A card shows only the photo, the name, the exam, the post and one line; the rest is
 * in the window.
 */

/** The parts of a story a card and the window read. The staff preview passes a draft with a local photo. */
export type StoryView = Pick<
  PublicStory,
  | "id"
  | "track"
  | "nameBn"
  | "nameEn"
  | "titleBn"
  | "titleEn"
  | "examBn"
  | "examEn"
  | "resultYear"
  | "meritRank"
  | "quoteBn"
  | "quoteEn"
  | "storyBn"
  | "storyEn"
  | "focusX"
  | "focusY"
  | "photoUrl"
  | "thumbUrl"
>;

/** A year as digits only, with no thousands comma: "২০২৪" in Bangla. */
export function yearText(year: number, locale: "en" | "bn"): string {
  return locale === "bn" ? toBengaliDigits(String(year)) : String(year);
}

/** The first letters of the first two words, for a story with no photo yet. */
function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("");
}

/**
 * The round photo. `src` is a ready URL (the staff preview's blob); otherwise the story's public path is used, the thumb for small
 * sizes. The focus point keeps the face in the middle of the circle.
 */
export function StoryPhoto({ story, size, src, className }: { story: StoryView; size: number; src?: string | null; className?: string }) {
  const { locale } = useLocale();
  const name = storyText(story, "name", locale);
  const path = size <= 96 ? story.thumbUrl : story.photoUrl;
  const url = src !== undefined ? src : path ? apiUrl(path) : null;
  // The URL that failed to load, so a new URL (a new photo) is tried again.
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const broken = url !== null && brokenUrl === url;
  return (
    <span
      className={cn("relative block shrink-0 overflow-hidden rounded-full bg-accent/15 ring-2 ring-accent/60 ring-offset-2 ring-offset-card", className)}
      style={{ width: size, height: size }}
    >
      {url && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- API images, sized by the circle
        <img
          src={url}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onError={() => setBrokenUrl(url)}
          className="size-full object-cover"
          style={{ objectPosition: `${story.focusX}% ${story.focusY}%` }}
        />
      ) : (
        <span aria-hidden="true" className="flex size-full items-center justify-center font-bold text-text-accent" style={{ fontSize: size * 0.36 }}>
          {initials(name)}
        </span>
      )}
    </span>
  );
}

/** The post as a small pill. */
function TitlePill({ text, className }: { text: string; className?: string }) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full bg-accent/10 px-3 py-1 text-meta font-bold text-text-accent", className)}>
      <Award aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="truncate pb-px">{text}</span>
    </span>
  );
}

/**
 * One story as a small card: photo, name and exam on top, the post, then the one-line quote. A button that opens the window.
 * `copy` marks the drifting duplicate in the collage, which the keyboard skips.
 */
export function StoryCard({
  story,
  onOpen,
  copy = false,
  photoSrc,
  focusClass = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
  textLocale,
}: {
  story: StoryView;
  onOpen?: (story: StoryView) => void;
  copy?: boolean;
  photoSrc?: string | null;
  focusClass?: string;
  /** The language of the story's texts, when it differs from the page's (the staff preview). */
  textLocale?: Locale;
}) {
  const { t, locale: pageLocale } = useLocale();
  const locale = textLocale ?? pageLocale;
  const name = storyText(story, "name", locale);
  const title = storyText(story, "title", locale);
  const exam = storyText(story, "exam", locale);
  const quote = storyText(story, "quote", locale);
  return (
    <button
      type="button"
      tabIndex={copy ? -1 : 0}
      onClick={() => onOpen?.(story)}
      aria-label={t("successStories.cardLabel", { name, title })}
      className={cn(
        "group block w-full rounded-card border border-border bg-card p-5 text-start text-text shadow-elev-1",
        "hover:border-accent fx:hover:-translate-y-1 fx:hover:shadow-elev-2",
        fx.transition,
        focusClass,
      )}
    >
      <span className="flex items-center gap-3">
        <StoryPhoto story={story} size={48} src={photoSrc} />
        <span className="grid min-w-0 gap-0.5">
          <span className="line-clamp-1 pb-px font-bold">{name}</span>
          {exam || story.resultYear ? (
            <span className="line-clamp-1 pb-px text-meta text-muted">
              {[exam, story.resultYear ? yearText(story.resultYear, locale) : ""].filter(Boolean).join(" · ")}
            </span>
          ) : null}
        </span>
      </span>
      <TitlePill text={title} className="mt-3" />
      {quote ? (
        <span className="relative mt-3 block">
          <Quote
            aria-hidden="true"
            className="absolute -top-1 start-0 size-4 fill-accent/20 text-accent fx-transition fx:group-hover:-rotate-12 fx:group-hover:scale-110"
          />
          <span className="line-clamp-4 block ps-6 pb-px text-body leading-relaxed text-text/85">{quote}</span>
        </span>
      ) : null}
    </button>
  );
}

/** The whole story in a window, with previous and next through `list`. */
export function StoryDialog({ list, openId, onOpenId }: { list: StoryView[]; openId: string | null; onOpenId: (id: string | null) => void }) {
  const { t, locale } = useLocale();
  const at = list.findIndex((story) => story.id === openId);
  const story = at >= 0 ? list[at] : null;
  const go = (step: number) => {
    if (at < 0 || list.length < 2) return;
    onOpenId(list[(at + step + list.length) % list.length].id);
  };
  const name = story ? storyText(story, "name", locale) : "";
  const exam = story ? storyText(story, "exam", locale) : "";
  const quote = story ? storyText(story, "quote", locale) : "";
  const body = story ? storyText(story, "story", locale) : "";
  const facts = story
    ? [exam, story.resultYear ? yearText(story.resultYear, locale) : "", story.meritRank ? t("successStories.rank", { n: formatNumber(story.meritRank, locale) }) : ""].filter(Boolean)
    : [];
  return (
    <Dialog open={story !== null} onOpenChange={(open) => (open ? null : onOpenId(null))} title={name} className="sm:max-w-xl">
      {story ? (
        <div className="grid gap-4">
          <div className="flex items-center gap-4">
            <StoryPhoto story={story} size={88} />
            <div className="grid min-w-0 gap-2">
              <TitlePill text={storyText(story, "title", locale)} className="w-fit" />
              {facts.length ? <span className="text-meta text-muted">{facts.join(" · ")}</span> : null}
            </div>
          </div>
          {quote ? <blockquote className="border-s-4 border-accent ps-4 text-body font-semibold leading-relaxed">{quote}</blockquote> : null}
          {body ? <p className="whitespace-pre-line text-body leading-relaxed text-muted">{body}</p> : null}
          {list.length > 1 ? (
            <div className="flex items-center justify-between border-t border-border pt-3">
              <IconButton label={t("successStories.dialog.prev")} icon={<ChevronLeft aria-hidden="true" className="size-5 rtl:rotate-180" />} onClick={() => go(-1)} />
              <span className="text-meta text-muted tabular-nums">
                {formatNumber(at + 1, locale)} / {formatNumber(list.length, locale)}
              </span>
              <IconButton label={t("successStories.dialog.next")} icon={<ChevronRight aria-hidden="true" className="size-5 rtl:rotate-180" />} onClick={() => go(1)} />
            </div>
          ) : null}
        </div>
      ) : null}
    </Dialog>
  );
}
