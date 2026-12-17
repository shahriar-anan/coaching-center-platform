"use client";

import { useState } from "react";
import { Heart } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { shownCount, useBlogLike, type BlogCard } from "@/lib/api/content/blog";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/components/ui/cn";

/**
 * The like button: a heart and the count. Anyone may like (a visitor's like is kept per browser). Pressing it again takes the like
 * back. The count is the server's real answer plus the display offset (`shownCount`); the stored number never changes.
 */
export function LikeButton({ card }: { card: Pick<BlogCard, "id" | "liked" | "likeCount"> }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const like = useBlogLike();
  const [state, setState] = useState({ liked: card.liked, likeCount: card.likeCount });
  const shown = like.data ?? state;

  async function press() {
    try {
      const next = await like.mutateAsync({ id: card.id, liked: shown.liked });
      setState(next);
    } catch {
      toast({ title: t("blog.likeFailed"), tone: "danger" });
    }
  }

  return (
    <button
      type="button"
      onClick={press}
      disabled={like.isPending}
      aria-pressed={shown.liked}
      className={cn(
        "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-label font-semibold fx-transition duration-200",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60",
        shown.liked ? "border-accent bg-accent/15 text-text" : "border-border bg-card text-text hover:border-accent",
      )}
    >
      <Heart aria-hidden="true" className={cn("size-4", shown.liked && "fill-accent text-accent")} />
      <span>{shown.liked ? t("blog.liked") : t("blog.like")}</span>
      <span className="tabular-nums text-muted">{formatNumber(shownCount(shown.likeCount), locale)}</span>
    </button>
  );
}
