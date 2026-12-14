"use client";

import Link from "next/link";
import { Play } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { apiUrl } from "@/lib/config";
import { formatNumber } from "@/lib/format";
import type { BlogCard } from "@/lib/api/content/blog";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { Pill } from "@/components/ui/pill";
import { LikeButton } from "@/components/content/blog/like-button";
import { ShareMenu } from "@/components/content/blog/share-menu";
import { postDate, youtubeThumb } from "@/components/content/blog/blog-links";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent";

/** The language mark on a post: small, so the reader knows the language before opening it. */
function LanguageMark({ language }: { language: BlogCard["language"] }) {
  const { t } = useLocale();
  return <span className="text-meta font-semibold text-muted">{language === "BN" ? t("blog.languageBn") : t("blog.languageEn")}</span>;
}

/** A written post: the cover (or a plain navy panel with the title), the title, the short description and the date. */
export function ArticleCard({ card }: { card: BlogCard }) {
  const { t, locale } = useLocale();
  return (
    <article
      className={cn(
        "group flex h-full min-w-0 flex-col rounded-card border border-border bg-card fx-transition duration-200 hover:border-accent",
        fx.liftCard,
      )}
    >
      <Link href={`/blog/${card.id}`} className={cn("flex min-w-0 flex-1 flex-col", FOCUS)}>
        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-t-card bg-band">
          {card.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- the API serves the cover; there is no image optimiser for it
            <img src={apiUrl(card.coverUrl)} alt={t("blog.coverAlt", { title: card.title })} loading="lazy" className="absolute inset-0 size-full object-cover" />
          ) : (
            <div aria-hidden="true" className="absolute inset-0 grid place-items-center bg-[linear-gradient(135deg,var(--band),color-mix(in_oklab,var(--band)_80%,#3b6cc4))] p-5 text-center font-display text-card-title font-extrabold text-on-band">
              {card.title}
            </div>
          )}
          {card.pinned ? (
            <span className="absolute start-3 top-3">
              <Pill tone="accent">{t("blog.pinned")}</Pill>
            </span>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
          <p className="line-clamp-2 text-card-title font-bold leading-snug text-text group-hover:text-text-accent fx-transition">{card.title}</p>
          {card.summary ? <p className="line-clamp-3 text-meta leading-relaxed text-muted">{card.summary}</p> : null}
          <p className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-meta tabular-nums text-muted">
            <span>{postDate(card.publishedAt, locale)}</span>
            {card.readMinutes ? <span>{t("blog.readMinutes", { n: formatNumber(card.readMinutes, locale) })}</span> : null}
            <LanguageMark language={card.language} />
          </p>
        </div>
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
        <LikeButton card={card} />
        <ShareMenu kind="ARTICLE" id={card.id} title={card.title} youtubeId={null} />
      </div>
    </article>
  );
}

/** A video post: a big YouTube thumbnail with a play button. Clicking it, or the title, opens the video on YouTube. */
export function VideoCard({ card }: { card: BlogCard }) {
  const { t, locale } = useLocale();
  const youtube = card.youtubeId ? `https://www.youtube.com/watch?v=${card.youtubeId}` : "#";
  return (
    <article
      className={cn(
        "group flex h-full min-w-0 flex-col rounded-card border border-border bg-card fx-transition duration-200 hover:border-accent",
        fx.liftCard,
      )}
    >
      <a href={youtube} target="_blank" rel="noopener noreferrer" className={cn("relative block aspect-video w-full overflow-hidden rounded-t-card bg-black", FOCUS)}>
        {card.youtubeId ? (
          // eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail, loaded straight from YouTube
          <img src={youtubeThumb(card.youtubeId)} alt={card.title} loading="lazy" className="absolute inset-0 size-full object-cover" />
        ) : null}
        <span aria-hidden="true" className="absolute inset-0 grid place-items-center">
          <span className="grid size-16 place-items-center rounded-full bg-accent text-on-accent shadow-elev-3 ring-8 ring-accent/25 fx-transition duration-300 fx:group-hover:scale-110">
            <Play className="size-7 fill-current" />
          </span>
        </span>
        {card.pinned ? (
          <span className="absolute start-3 top-3">
            <Pill tone="accent">{t("blog.pinned")}</Pill>
          </span>
        ) : null}
      </a>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
        <a href={youtube} target="_blank" rel="noopener noreferrer" className={cn("line-clamp-2 rounded text-card-title font-bold leading-snug text-text hover:text-text-accent", FOCUS)}>
          {card.title}
        </a>
        {card.summary ? <p className="line-clamp-3 text-meta leading-relaxed text-muted">{card.summary}</p> : null}
        <p className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-meta tabular-nums text-muted">
          <span>{postDate(card.publishedAt, locale)}</span>
          <LanguageMark language={card.language} />
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
        <LikeButton card={card} />
        <ShareMenu kind="VIDEO" id={card.id} title={card.title} youtubeId={card.youtubeId} />
      </div>
    </article>
  );
}
