"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Clapperboard, Search, Tag } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { categoryName, usePublicBlog, usePublicBlogCategories, type BlogCard, type BlogKind } from "@/lib/api/content/blog";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SearchInput } from "@/components/ui/search-input";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { menuPanel } from "@/components/ui/menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/ui/reveal";
import { YouTubeIcon, FacebookIcon } from "@/components/shell/social-icons";
import { ArticleCard, VideoCard } from "@/components/content/blog/post-cards";
import { FOLLOW_LINKS } from "@/components/content/blog/blog-links";
import { cn } from "@/components/ui/cn";

/** The public blog page: the headline band, the follow buttons, then the posts with filters and search. */
export function BlogListPage() {
  return (
    <Suspense fallback={<Skeleton variant="card" count={3} />}>
      <BlogListInner />
    </Suspense>
  );
}

function BlogListInner() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const kind: "" | BlogKind = params.get("kind") === "VIDEO" ? "VIDEO" : params.get("kind") === "ARTICLE" ? "ARTICLE" : "";
  const urlQuery = params.get("q") ?? "";
  const categoryId = params.get("category") ?? "";
  const [text, setText] = useState(urlQuery);
  // The search is an icon until tapped. It stays open while it holds text.
  const [searchOpen, setSearchOpen] = useState(urlQuery !== "");
  const searchBox = useRef<HTMLDivElement>(null);
  const categories = usePublicBlogCategories();
  const categoryList = categories.data ?? [];
  const chosen = categoryList.find((category) => category.id === categoryId) ?? null;

  // The filters live in the address, so a filtered list can be shared. The search waits a moment after the last key.
  useEffect(() => {
    if (text === urlQuery) return;
    const timer = setTimeout(() => setQuery({ q: text.trim() || null }), 300);
    return () => clearTimeout(timer);
    // setQuery is stable enough for this timer; it reads the latest params through the router.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  function setQuery(change: { kind?: string | null; q?: string | null; category?: string | null }) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(change)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const list = usePublicBlog(kind, urlQuery, categoryId);
  const items: BlogCard[] = list.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="flex flex-col">
      <section aria-labelledby="blog-title" className="relative overflow-hidden bg-band bg-[linear-gradient(160deg,color-mix(in_oklab,var(--band)_86%,black)_0%,var(--band)_55%,color-mix(in_oklab,var(--band)_84%,#3b6cc4)_100%)] px-4 py-7 text-on-band md:py-9">
        <div className="relative mx-auto grid max-w-6xl items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
          <div className="grid max-w-2xl gap-4">
            <div>
              <p className="text-label font-bold text-accent">{t("blog.title")}</p>
              <h1 id="blog-title" className="mt-1 font-display text-[28px] font-extrabold leading-tight tracking-[-0.01em] md:text-[34px]">
                {t("blog.headline")}
              </h1>
              <p className="mt-2 text-body text-on-band/80">{t("blog.purpose")}</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
              <p className="text-meta font-semibold text-on-band/80">{t("blog.followTitle")}</p>
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <FollowButton href={FOLLOW_LINKS.youtube} label={t("blog.followYoutube")} soon={t("blog.followSoon")} icon={<YouTubeIcon className="size-5" />} />
                <FollowButton href={FOLLOW_LINKS.facebook} label={t("blog.followFacebook")} soon={t("blog.followSoon")} icon={<FacebookIcon className="size-5" />} />
              </div>
            </div>
          </div>
          <div className="relative hidden w-full lg:block lg:justify-self-end">
            <span aria-hidden="true" className="absolute -bottom-2 -start-2 size-full rounded-card border-2 border-accent/70" />
            <div className="relative aspect-[4/3] overflow-hidden rounded-card shadow-elev-3">
              {/* The photo carries the old navy wedge at its lower left; it is drawn larger from the top right corner so the wedge falls outside the frame. */}
              <Image
                src="/brand/classroom.webp"
                alt={t("blog.bannerAlt")}
                width={419}
                height={582}
                sizes="(min-width: 1024px) 384px, 100vw"
                className="absolute inset-0 size-full origin-top-right scale-[1.32] object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-6 md:py-8">
        <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <SegmentedControl
            ariaLabel={t("blog.kindLabel")}
            value={kind || "ALL"}
            onChange={(value) => setQuery({ kind: value === "ALL" ? null : value })}
            options={[
              { value: "ALL", label: t("blog.filterAll") },
              { value: "ARTICLE", label: t("blog.filterArticles") },
              { value: "VIDEO", label: t("blog.filterVideos") },
            ]}
          />
          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            {searchOpen ? (
              <div
                ref={searchBox}
                className="w-full sm:w-64"
                onBlur={(event) => {
                  if (!text && !event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false);
                }}
              >
                <SearchInput value={text} onChange={setText} placeholder={t("blog.searchPlaceholder")} id="blog-search" />
              </div>
            ) : (
              <IconButton
                label={t("blog.searchOpen")}
                icon={<Search aria-hidden="true" className="size-5" />}
                className="border border-border-control bg-card"
                onClick={() => {
                  setSearchOpen(true);
                  // The box mounts on the next render; focus it then.
                  requestAnimationFrame(() => searchBox.current?.querySelector("input")?.focus());
                }}
              />
            )}
            {categoryList.length > 0 ? (
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    aria-label={t("blog.categoryLabel")}
                    className={cn(
                      "inline-flex min-h-11 max-w-[14rem] items-center gap-2 rounded-control border px-3.5 text-label font-semibold fx-transition hover:bg-bg focus-visible:outline-2 focus-visible:outline-accent",
                      chosen ? "border-accent bg-accent/10 text-text-accent" : "border-border-control bg-card text-text",
                    )}
                  >
                    <Tag aria-hidden="true" className="size-4 shrink-0" />
                    <span className="truncate">{chosen ? categoryName(chosen, locale) : t("blog.categoryLabel")}</span>
                    <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content align="end" sideOffset={6} className={cn("grid max-h-80 min-w-52 gap-0.5 overflow-y-auto", menuPanel)}>
                    <DropdownMenu.RadioGroup value={categoryId} onValueChange={(value) => setQuery({ category: value || null })}>
                      {[{ id: "", label: t("blog.categoryAll") }, ...categoryList.map((category) => ({ id: category.id, label: categoryName(category, locale) }))].map((option) => (
                        <DropdownMenu.RadioItem
                          key={option.id || "all"}
                          value={option.id}
                          className="flex min-h-10 cursor-pointer select-none items-center justify-between gap-3 rounded-control px-3 text-label outline-none data-[highlighted]:bg-accent/10 data-[state=checked]:font-bold"
                        >
                          {option.label}
                          <DropdownMenu.ItemIndicator>
                            <Check aria-hidden="true" className="size-4 text-text-accent" />
                          </DropdownMenu.ItemIndicator>
                        </DropdownMenu.RadioItem>
                      ))}
                    </DropdownMenu.RadioGroup>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            ) : null}
          </div>
        </div>

        {list.isPending ? (
          <Skeleton variant="card" count={3} />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : items.length === 0 ? (
          urlQuery || categoryId ? (
            <EmptyState title={t("blog.noMatch")} />
          ) : (
            <EmptyState title={t("blog.empty")} body={t("blog.emptyBody")} />
          )
        ) : (
          <>
            <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((card, index) => (
                <Reveal key={card.id} as="li" index={index % 6} className="min-w-0">
                  {card.kind === "VIDEO" ? <VideoCard card={card} /> : <ArticleCard card={card} />}
                </Reveal>
              ))}
            </ul>
            {list.hasNextPage ? (
              <div className="mt-8 flex justify-center">
                <Button variant="secondary" onClick={() => void list.fetchNextPage()} loading={list.isFetchingNextPage}>
                  {t("blog.loadMore")}
                </Button>
              </div>
            ) : null}
          </>
        )}
        <p className="mt-10 flex items-center gap-2 text-meta text-muted">
          <Clapperboard aria-hidden="true" className="size-4" />
          <Link href="/materials" className="font-semibold text-text-accent hover:underline">
            {t("materials.title")}
          </Link>
        </p>
      </section>
    </div>
  );
}

/** A follow button. Until its link is set it reads "Link coming soon" and is disabled, so no empty link is shown. */
function FollowButton({ href, label, soon, icon }: { href: string | null; label: string; soon: string; icon: React.ReactNode }) {
  const base = cn(
    "inline-flex min-h-12 w-full items-center gap-3 rounded-full border px-5 font-bold fx-transition duration-200 sm:w-auto",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
  );
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cn(base, "border-on-band/30 bg-on-band/10 text-on-band hover:border-accent hover:text-accent")}>
        {icon}
        {label}
      </a>
    );
  }
  return (
    <span aria-disabled="true" className={cn(base, "cursor-not-allowed py-2 border-on-band/15 text-on-band/60")}>
      {icon}
      <span className="grid leading-tight">
        <span>{label}</span>
        <span className="text-meta font-normal">({soon})</span>
      </span>
    </span>
  );
}
