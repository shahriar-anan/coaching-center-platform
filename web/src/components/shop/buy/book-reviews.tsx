"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Pill } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { StarInput, Stars } from "@/components/ui/stars";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatNumber } from "@/lib/format";
import { useDeleteReview, useReviews, useSaveReview } from "@/lib/api/shop/buy";
import { useShopErrorText } from "@/lib/api/shop/client";
import type { Review, ReviewPage } from "@/lib/api/shop/types";
import { bookPath } from "@/components/shop/kit/shop-text";

/** The reviews of a book: the summary, the readers' reviews, the caller's own review, and the form that the server allows (`can`). */
export function BookReviews({ bookId }: { bookId: string }) {
  const { t } = useLocale();
  const reviews = useReviews(bookId);

  if (reviews.isError) {
    return <ErrorState onRetry={() => void reviews.refetch()} message={t("shopBuy.reviews.loadFailed")} error={reviews.error} />;
  }
  const first = reviews.data?.pages[0];
  if (!reviews.data || !first) return <Skeleton variant="card" count={2} />;

  // A review can come back on more than one page; each shows once.
  const seen = new Set<string>();
  const all: Review[] = [];
  for (const page of reviews.data.pages) {
    for (const review of page.items) {
      if (!seen.has(review.id)) {
        seen.add(review.id);
        all.push(review);
      }
    }
  }
  const mine = all.find((review) => review.mine) ?? null;
  const others = all.filter((review) => !review.mine);

  if (first.can === "OFF") {
    return <p className="text-body text-muted">{t("shopBuy.reviews.off")}</p>;
  }

  return (
    <div className="grid gap-6">
      <Summary page={first} />

      {mine ? <OwnReview review={mine} bookId={bookId} /> : null}

      <ReviewForm key={mine ? `${mine.id}-${mine.rating}-${mine.body ?? ""}` : "new"} bookId={bookId} page={first} mine={mine} />

      {others.length === 0 && first.summary.count === 0 ? <p className="text-body text-muted">{t("shopBuy.reviews.none")}</p> : null}
      {others.length > 0 ? (
        <ul className="grid gap-4">
          {others.map((review) => (
            <li key={review.id}>
              <ReviewItem review={review} />
            </li>
          ))}
        </ul>
      ) : null}

      {reviews.hasNextPage ? (
        <div>
          <Button variant="secondary" loading={reviews.isFetchingNextPage} onClick={() => void reviews.fetchNextPage()}>
            {t("shopBuy.reviews.loadMore")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function starLabel(count: number, locale: "en" | "bn", t: (key: string, params?: Record<string, string | number>) => string): string {
  return count === 1 ? t("shopBuy.reviews.starOne") : t("shopBuy.reviews.starMany", { count: formatNumber(count, locale) });
}

/** The average, the count, and a bar per star from 5 down to 1. */
function Summary({ page }: { page: ReviewPage }) {
  const { t, locale } = useLocale();
  const { summary } = page;
  if (summary.count === 0) return null;
  const average = formatNumber(summary.average, locale, { decimals: 1 });
  return (
    <section aria-label={t("shopBuy.reviews.title")} className="grid gap-4 rounded-card border border-border bg-card p-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:p-5">
      <div className="grid content-start justify-items-start gap-1">
        <p className="text-title font-extrabold tabular-nums text-text">{average}</p>
        <Stars value={summary.average} label={t("shopBuy.reviews.average", { average })} />
        <p className="text-meta text-muted">{t("shopBuy.reviews.count", { count: formatNumber(summary.count, locale) })}</p>
      </div>
      <ul className="grid content-center gap-1.5">
        {[5, 4, 3, 2, 1].map((stars) => {
          const count = summary.histogram[stars - 1] ?? 0;
          const width = summary.count > 0 ? (count / summary.count) * 100 : 0;
          return (
            <li key={stars} className="grid grid-cols-[4.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-meta">
              <span className="text-muted">{starLabel(stars, locale, t)}</span>
              <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-inset">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${width}%` }} />
              </span>
              <span className="text-end tabular-nums text-muted">{formatNumber(count, locale)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The caller's own review: its status, and delete. The form above edits it. */
function OwnReview({ review, bookId }: { review: Review; bookId: string }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const remove = useDeleteReview(bookId);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-accent/40 bg-accent/5 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-label font-semibold text-text">{t("shopBuy.reviews.yours")}</span>
        <Stars value={review.rating} label={starLabel(review.rating, locale, t)} size="size-3.5" />
        {review.status === "PENDING" ? <Pill tone="warn">{t("shopBuy.reviews.pending")}</Pill> : null}
        {review.status === "HIDDEN" ? <Pill tone="muted">{t("shopBuy.reviews.hiddenMine")}</Pill> : null}
      </div>
      <Button variant="danger" size="sm" onClick={() => setConfirmOpen(true)}>
        {t("shopBuy.reviews.delete")}
      </Button>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t("shopBuy.reviews.deleteTitle")}
        body={t("shopBuy.reviews.deleteBody")}
        confirmLabel={t("shopBuy.reviews.deleteConfirm")}
        tone="danger"
        onConfirm={async () => {
          try {
            await remove.mutateAsync();
            toast({ title: t("shopBuy.reviews.deleted"), tone: "ok" });
          } catch (error) {
            throw new Error(errorText(error));
          }
        }}
      />
    </div>
  );
}

/** One reader's review. */
function ReviewItem({ review }: { review: Review }) {
  const { t, locale } = useLocale();
  return (
    <article className="grid gap-2 border-b border-border pb-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Stars value={review.rating} label={starLabel(review.rating, locale, t)} size="size-3.5" />
        <span className="text-label font-semibold text-text">{review.authorName}</span>
        <span className="text-meta text-muted">{formatDate(review.createdAt, locale, { year: "auto" })}</span>
      </div>
      {review.body ? <p className="whitespace-pre-line text-body text-text">{review.body}</p> : null}
    </article>
  );
}

/**
 * The form for the caller's review, by `can`: a visitor is asked to sign in, a non-buyer is told why, and a buyer (or any signed-in
 * reader, when the setting allows) gets the stars and, when the setting allows, the text.
 */
function ReviewForm({ bookId, page, mine }: { bookId: string; page: ReviewPage; mine: Review | null }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const save = useSaveReview(bookId);
  const [rating, setRating] = useState<number | null>(mine?.rating ?? null);
  const [body, setBody] = useState(mine?.body ?? "");
  const [error, setError] = useState<string | null>(null);

  if (page.can === "SIGN_IN") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-3">
        <p className="text-label text-text">{t("shopBuy.reviews.signIn")}</p>
        <Button variant="secondary" href={`/login?next=${encodeURIComponent(bookPath(bookId))}`}>
          {t("shopBuy.signIn")}
        </Button>
      </div>
    );
  }
  if (page.can === "NOT_BUYER") {
    return <p className="text-body text-muted">{t("shopBuy.reviews.notBuyer")}</p>;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (rating === null) {
      setError(t("shopBuy.reviews.needRating"));
      return;
    }
    setError(null);
    save.mutate(
      { rating, body: page.textAllowed && body.trim() ? body.trim() : null },
      {
        onSuccess: (saved) =>
          toast({
            title: saved.status === "APPROVED" ? t("shopBuy.reviews.saved") : t("shopBuy.reviews.savedPending"),
            tone: "ok",
          }),
        onError: (failure) => toast({ title: errorText(failure), tone: "danger" }),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
      <h3 className="text-card-title font-bold text-text">{mine ? t("shopBuy.reviews.update") : t("shopBuy.reviews.write")}</h3>
      <div className="grid gap-1.5">
        <span className="text-label font-medium text-text">{t("shopBuy.reviews.ratingGroup")}</span>
        <StarInput
          label={t("shopBuy.reviews.ratingGroup")}
          value={rating}
          onChange={(next) => {
            setRating(next);
            setError(null);
          }}
          labelFor={(stars) => starLabel(stars, locale, t)}
          disabled={save.isPending}
        />
        {error ? <p className="text-meta text-danger">{error}</p> : null}
      </div>
      {page.textAllowed ? (
        <Field label={t("shopBuy.reviews.text")} hint={t("shopBuy.reviews.textHint")}>
          <Textarea rows={3} value={body} maxLength={2000} onChange={(event) => setBody(event.target.value)} />
        </Field>
      ) : (
        <p className="text-meta text-muted">{t("shopBuy.reviews.starsOnly")}</p>
      )}
      <div>
        <Button type="submit" loading={save.isPending}>
          {mine ? t("shopBuy.reviews.update") : t("shopBuy.reviews.submit")}
        </Button>
      </div>
    </form>
  );
}
