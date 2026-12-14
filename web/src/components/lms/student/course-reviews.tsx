"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatNumber } from "@/lib/format";
import { useLmsReviews, useWriteReview } from "@/lib/api/lms/hooks";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Pill } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { StarInput, Stars } from "@/components/ui/stars";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useErrorText } from "@/components/lms/shared/lms-common";

/** A review form for an enrolled student who has not written one (D18). The review waits for approval, as exam reviews do. */
function WriteReview({ courseId }: { courseId: string }) {
  const { t, locale } = useLocale();
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const write = useWriteReview(courseId);
  const { toast } = useToast();
  const errorText = useErrorText();
  return (
    <form
      className="grid gap-3 rounded-card border border-border bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!rating) return;
        write.mutate(
          { rating, comment: comment.trim() || null },
          {
            onSuccess: () => toast({ title: t("courses.reviews.sent"), tone: "ok" }),
            onError: (error) => toast({ title: errorText(error), tone: "danger" }),
          },
        );
      }}
    >
      <p className="font-bold">{t("courses.reviews.writeTitle")}</p>
      <StarInput
        value={rating}
        onChange={setRating}
        label={t("courses.reviews.rating")}
        labelFor={(star) => t("courses.reviews.stars", { count: formatNumber(star, locale) })}
      />
      <Field label={t("courses.reviews.comment")} hint={t("courses.reviews.commentHint")}>
        <Textarea value={comment} maxLength={1000} rows={3} onChange={(event) => setComment(event.target.value)} />
      </Field>
      <div>
        <Button type="submit" disabled={!rating} loading={write.isPending}>
          {t("courses.reviews.submit")}
        </Button>
      </div>
    </form>
  );
}

export function CourseReviews({ courseId, canReview }: { courseId: string; canReview: boolean }) {
  const { t, locale } = useLocale();
  const reviews = useLmsReviews(courseId);
  return (
    <div className="grid gap-4">
      {canReview ? <WriteReview courseId={courseId} /> : null}
      {reviews.isPending ? (
        <Skeleton variant="card" count={2} />
      ) : reviews.isError ? (
        <ErrorState error={reviews.error} onRetry={() => void reviews.refetch()} />
      ) : (reviews.data ?? []).length === 0 ? (
        <EmptyState title={t("courses.reviews.none")} />
      ) : (
        <ul className="grid gap-3">
          {(reviews.data ?? []).map((review) => (
            <li key={review.id} className="grid gap-1.5 rounded-card border border-border bg-card p-4 fx-transition fx:hover:shadow-elev-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{review.authorName}</span>
                <span className="text-meta text-muted">{formatDate(review.createdAt, locale, { year: "auto" })}</span>
              </div>
              <Stars value={review.rating} label={t("courses.reviews.stars", { count: formatNumber(review.rating, locale) })} />
              {review.comment ? <p className="text-body">{review.comment}</p> : null}
              <div className="flex flex-wrap gap-2">
                {review.featured ? <Pill tone="accent">{t("courses.reviews.featured")}</Pill> : null}
                {review.mine && review.status === "PENDING" ? <Pill tone="warn">{t("courses.reviews.pending")}</Pill> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
