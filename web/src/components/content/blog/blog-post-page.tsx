"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, Play } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { apiUrl } from "@/lib/config";
import { formatNumber } from "@/lib/format";
import { useCountView, usePublicBlog, usePublicBlogPost, type BlogCard } from "@/lib/api/content/blog";
import { ErrorState } from "@/components/ui/error-state";
import { NotFoundState } from "@/components/ui/not-found-state";
import { Skeleton } from "@/components/ui/skeleton";
import { RichTextView } from "@/components/ui/rich-text-view";
import { Pill } from "@/components/ui/pill";
import { isNotFoundError } from "@/lib/api/errors";
import { LikeButton } from "@/components/content/blog/like-button";
import { ShareMenu } from "@/components/content/blog/share-menu";
import { BlogComments } from "@/components/content/blog/blog-comments";
import { ArticleCard, ViewsMark } from "@/components/content/blog/post-cards";
import { postDate, youtubeThumb } from "@/components/content/blog/blog-links";

/**
 * One post. An article shows its cover and its main content; a video shows its thumbnail and a Play button that opens YouTube in a
 * new tab. Every open of this page counts one view, for both kinds.
 */
export function BlogPostPage({ id }: { id: string }) {
  const { t, locale } = useLocale();
  const post = usePublicBlogPost(id);
  const { mutate: countView } = useCountView(id);

  // One view per open. The ref remembers the post already counted, so React's double mount in development counts once.
  const counted = useRef<string | null>(null);
  useEffect(() => {
    if (counted.current === id) return;
    counted.current = id;
    countView();
  }, [id, countView]);

  if (post.isPending) return <Skeleton variant="card" count={2} />;
  if (post.isError) {
    if (isNotFoundError(post.error)) {
      return <NotFoundState title={t("blog.notFound")} body={t("blog.notFoundBody")} backHref="/blog" backLabel={t("blog.back")} />;
    }
    return <ErrorState error={post.error} onRetry={() => void post.refetch()} />;
  }

  const { card, body } = post.data;
  const isVideo = card.kind === "VIDEO";

  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-10 md:py-14">
      <Link href="/blog" className="inline-flex min-h-11 items-center gap-2 text-label font-semibold text-text-accent hover:underline">
        <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
        {t("blog.back")}
      </Link>

      <header className="mt-6">
        <div className="flex flex-wrap items-center gap-3 text-meta text-muted">
          <Pill tone="accent">{isVideo ? t("blog.video") : t("blog.article")}</Pill>
          {card.pinned ? <Pill tone="muted">{t("blog.pinned")}</Pill> : null}
          <span>{postDate(card.publishedAt, locale)}</span>
          {card.writerName ? <span>{t("blog.byWriter", { name: card.writerName })}</span> : null}
          {card.readMinutes ? <span>{t("blog.readMinutes", { n: formatNumber(card.readMinutes, locale) })}</span> : null}
          <ViewsMark viewCount={card.viewCount} />
          <span>{card.language === "BN" ? t("blog.languageBn") : t("blog.languageEn")}</span>
        </div>
        <h1 className="mt-3 font-display text-[28px] font-extrabold leading-tight tracking-[-0.01em] text-text md:text-[38px]">{card.title}</h1>
        {card.summary ? <p className="mt-4 text-body leading-relaxed text-muted md:text-[18px]">{card.summary}</p> : null}
      </header>

      {isVideo ? (
        <VideoPanel card={card} />
      ) : card.coverUrl ? (
        <div className="relative mt-8 aspect-[16/9] w-full overflow-hidden rounded-card border border-border bg-band">
          {/* eslint-disable-next-line @next/next/no-img-element -- served by the API */}
          <img src={apiUrl(card.coverUrl)} alt={t("blog.coverAlt", { title: card.title })} className="absolute inset-0 size-full object-cover" />
        </div>
      ) : null}

      {!isVideo ? (
        <div className="mt-8">
          <RichTextView value={body} className="text-body leading-relaxed text-text [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-[24px] [&_h2]:font-extrabold [&_h3]:mt-6 [&_h3]:font-display [&_h3]:text-[20px] [&_h3]:font-bold [&_p]:mt-4 [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:ps-6 [&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:ps-6 [&_a]:text-text-accent [&_a]:underline" />
        </div>
      ) : null}

      <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
        <LikeButton card={card} />
        <ShareMenu id={card.id} title={card.title} />
      </div>

      <BlogComments postId={card.id} />

      <MorePosts currentId={card.id} />
    </article>
  );
}

/**
 * The video's thumbnail with Play. Play opens the video on YouTube in a new tab, and counts a view first. The player is YouTube's own
 * page.
 */
function VideoPanel({ card }: { card: BlogCard }) {
  const { t } = useLocale();
  const { mutate: countView } = useCountView(card.id);
  if (!card.youtubeId) return null;
  const href = `https://www.youtube.com/watch?v=${card.youtubeId}`;
  return (
    <div className="mt-8">
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => countView()} className="group relative block aspect-video w-full overflow-hidden rounded-card border border-border bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
        {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail */}
        <img src={youtubeThumb(card.youtubeId)} alt={card.title} className="absolute inset-0 size-full object-cover" />
        <span aria-hidden="true" className="absolute inset-0 grid place-items-center">
          <span className="grid size-20 place-items-center rounded-full bg-accent text-on-accent shadow-elev-3 ring-8 ring-accent/25 group-hover:scale-110 fx-transition duration-300">
            <Play className="size-8 fill-current" />
          </span>
        </span>
      </a>
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => countView()} className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-text-accent hover:underline">
        {t("blog.watchOnYoutube")}
      </a>
    </div>
  );
}

/** Three more posts, newest first, leaving this one out. */
function MorePosts({ currentId }: { currentId: string }) {
  const { t } = useLocale();
  const more = usePublicBlog("", "");
  const items = (more.data?.pages.flatMap((page) => page.items) ?? []).filter((card) => card.id !== currentId).slice(0, 3);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="blog-more" className="mt-14">
      <h2 id="blog-more" className="font-display text-[22px] font-extrabold text-text">
        {t("blog.morePosts")}
      </h2>
      <ul className="mt-5 grid gap-5 sm:grid-cols-3">
        {items.map((card) => (
          <li key={card.id} className="min-w-0">
            <ArticleCard card={card} />
          </li>
        ))}
      </ul>
    </section>
  );
}
