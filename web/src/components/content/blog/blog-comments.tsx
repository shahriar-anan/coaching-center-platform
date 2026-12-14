"use client";

import { useId, useState } from "react";
import { MessageCircle } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { useSession } from "@/lib/auth/session-context";
import { formatDateTime, formatNumber } from "@/lib/format";
import {
  COMMENT_MAX,
  useBlogComments,
  useDeleteOwnComment,
  usePostComment,
  type BlogComment,
} from "@/lib/api/content/blog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Pill } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/components/ui/cn";
import { useErrorText } from "@/components/lms/shared/lms-common";

/**
 * The comments under a blog post (13 Dec 2026). Anyone can read them; a signed-in reader writes one and it shows at once. One
 * level of replies. The reader can delete their own comment; staff hide or delete others from the staff list.
 */
export function BlogComments({ postId }: { postId: string }) {
  const { t, locale } = useLocale();
  const { session } = useSession();
  const comments = useBlogComments(postId);
  const signedIn = session.status === "authenticated";
  const total = comments.data?.pages[0]?.total ?? 0;
  const items = comments.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section aria-labelledby="blog-comments" className="mt-12">
      <h2 id="blog-comments" className="flex items-center gap-2 font-display text-[22px] font-extrabold text-text">
        <MessageCircle aria-hidden="true" className="size-5 text-text-accent" />
        {t("blog.comments.title")}
        {total > 0 ? (
          <span className="text-body font-semibold text-muted">
            ({total === 1 ? t("blog.comments.countOne") : t("blog.comments.count", { n: formatNumber(total, locale) })})
          </span>
        ) : null}
      </h2>

      <div className="mt-5">
        {session.status === "loading" ? null : signedIn ? <CommentForm postId={postId} parentId={null} /> : <SignInPrompt postId={postId} />}
      </div>

      <div className="mt-6">
        {comments.isPending ? (
          <Skeleton variant="card" count={2} />
        ) : comments.isError ? (
          <ErrorState error={comments.error} onRetry={() => void comments.refetch()} />
        ) : items.length === 0 ? (
          <p className="rounded-card border border-dashed border-border p-6 text-center text-body text-muted">{t("blog.comments.empty")}</p>
        ) : (
          <ul className="grid gap-4">
            {items.map((comment) => (
              <li key={comment.id}>
                <CommentItem postId={postId} comment={comment} canReply={signedIn} />
              </li>
            ))}
          </ul>
        )}
        {comments.hasNextPage ? (
          <div className="mt-5 flex justify-center">
            <Button variant="secondary" onClick={() => void comments.fetchNextPage()} loading={comments.isFetchingNextPage}>
              {t("blog.comments.loadMore")}
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** For a visitor: the comments can be read, and writing one needs an account. */
function SignInPrompt({ postId }: { postId: string }) {
  const { t } = useLocale();
  const next = encodeURIComponent(`/blog/${postId}#blog-comments`);
  return (
    <div className="flex flex-col gap-4 rounded-card border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-bold text-text">{t("blog.comments.signInTitle")}</p>
        <p className="mt-1 text-meta text-muted">{t("blog.comments.signInBody")}</p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button href={`/register?next=${next}`} variant="secondary" size="sm">
          {t("blog.comments.signUp")}
        </Button>
        <Button href={`/login?next=${next}`} size="sm">
          {t("blog.comments.signIn")}
        </Button>
      </div>
    </div>
  );
}

/** The box for a new comment, or for a reply when `parentId` is set. */
function CommentForm({ postId, parentId, onDone }: { postId: string; parentId: string | null; onDone?: () => void }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useErrorText();
  const post = usePostComment(postId);
  const [body, setBody] = useState("");
  const fieldId = useId();
  const left = COMMENT_MAX - body.length;
  const isReply = parentId !== null;

  async function submit() {
    const text = body.trim();
    if (!text) return;
    try {
      await post.mutateAsync({ body: text, parentId });
      setBody("");
      toast({ title: t("blog.comments.posted"), tone: "ok" });
      onDone?.();
    } catch (error) {
      const message = errorText(error);
      toast({ title: message === t("courses.errors.generic") ? t("blog.comments.failed") : message, tone: "danger" });
    }
  }

  return (
    <form
      className={cn("grid gap-2", !isReply && "rounded-card border border-border bg-card p-4")}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label htmlFor={fieldId} className="sr-only">
        {t("blog.comments.label")}
      </label>
      <Textarea
        id={fieldId}
        value={body}
        rows={isReply ? 2 : 3}
        maxLength={COMMENT_MAX}
        autoFocus={isReply}
        placeholder={isReply ? t("blog.comments.replyPlaceholder") : t("blog.comments.placeholder")}
        onChange={(event) => setBody(event.target.value)}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cn("text-meta tabular-nums", left < 100 ? "text-text" : "text-muted")} aria-live="polite">
          {left < 300 ? t("blog.comments.left", { n: formatNumber(left, locale) }) : ""}
        </span>
        <div className="flex gap-2">
          {onDone ? (
            <Button type="button" variant="ghost" size="sm" onClick={onDone}>
              {t("blog.comments.cancel")}
            </Button>
          ) : null}
          <Button type="submit" size="sm" disabled={!body.trim()} loading={post.isPending}>
            {isReply ? t("blog.comments.postReply") : t("blog.comments.post")}
          </Button>
        </div>
      </div>
    </form>
  );
}

/** One top-level comment with its replies, and the reply box when it is open. */
function CommentItem({ postId, comment, canReply }: { postId: string; comment: BlogComment; canReply: boolean }) {
  const { t } = useLocale();
  const [replying, setReplying] = useState(false);
  return (
    <div className="rounded-card border border-border bg-card p-4">
      <CommentBody postId={postId} comment={comment} onReply={canReply ? () => setReplying(true) : undefined} />
      {comment.replies.length > 0 || replying ? (
        <div className="mt-4 grid gap-4 border-s-2 border-border ps-4 sm:ms-12" aria-label={t("blog.comments.replies", { name: comment.authorName })} role="group">
          {comment.replies.map((reply) => (
            <CommentBody key={reply.id} postId={postId} comment={reply} onReply={canReply ? () => setReplying(true) : undefined} />
          ))}
          {replying ? <CommentForm postId={postId} parentId={comment.id} onDone={() => setReplying(false)} /> : null}
        </div>
      ) : null}
    </div>
  );
}

/** The name, date and text of a comment, with Reply and (for the author) Delete. */
function CommentBody({ postId, comment, onReply }: { postId: string; comment: BlogComment; onReply?: () => void }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const remove = useDeleteOwnComment(postId);
  const [confirming, setConfirming] = useState(false);
  const initial = comment.authorName.trim().charAt(0).toUpperCase() || "?";

  return (
    <article className="flex gap-3">
      <span
        aria-hidden="true"
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-full text-label font-bold",
          comment.staff ? "bg-band text-on-band" : "bg-accent/15 text-text",
        )}
      >
        {initial}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-text">{comment.authorName}</span>
          {comment.staff ? <Pill tone="accent">{t("blog.comments.staff")}</Pill> : null}
          {comment.mine ? <Pill tone="muted">{t("blog.comments.you")}</Pill> : null}
          <time dateTime={comment.createdAt} className="text-meta text-muted">
            {formatDateTime(comment.createdAt, locale, { year: "auto" })}
          </time>
        </div>
        <p className="mt-1.5 whitespace-pre-wrap break-words text-body leading-relaxed text-text">{comment.body}</p>
        {onReply || comment.mine ? (
          <div className="-ms-3 mt-1 flex gap-1">
            {onReply ? (
              <Button variant="ghost" size="sm" onClick={onReply}>
                {t("blog.comments.reply")}
              </Button>
            ) : null}
            {comment.mine ? (
              <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
                {t("blog.comments.delete")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("blog.comments.deleteTitle")}
        body={t("blog.comments.deleteBody")}
        confirmLabel={t("blog.comments.delete")}
        tone="danger"
        onConfirm={async () => {
          await remove.mutateAsync(comment.id);
          toast({ title: t("blog.comments.deleted"), tone: "ok" });
        }}
      />
    </article>
  );
}
