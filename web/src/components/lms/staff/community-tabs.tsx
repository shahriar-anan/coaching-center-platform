"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatDateTime, pickTitle } from "@/lib/format";
import {
  useAnswerQuestion,
  useCourseAnnouncements,
  useHideQuestion,
  useModerateReview,
  usePostAnnouncement,
  useStaffCourseReviews,
  useStaffQuestions,
} from "@/lib/api/lms/staff";
import type { LmsStaffQuestion } from "@/lib/api/lms/types";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Pill } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Stars } from "@/components/ui/stars";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { useErrorText, useLmsRole } from "@/components/lms/shared/lms-common";

/** Q&A on the course's classes (D16): answer, or hide a question. Instructors answer their own courses. */
export function QuestionsTab({ courseId }: { courseId: string }) {
  const { t, locale } = useLocale();
  const role = useLmsRole();
  const questions = useStaffQuestions(courseId);
  if (questions.isPending) return <Skeleton variant="rows" count={3} />;
  if (questions.isError) return <ErrorState error={questions.error} onRetry={() => void questions.refetch()} />;
  const rows = questions.data ?? [];
  if (rows.length === 0) return <EmptyState title={t("courses.staff.noQuestions")} body={t("courses.staff.noQuestionsBody")} />;
  return (
    <ul className="grid gap-3">
      {rows.map((question) => (
        <QuestionRow key={question.id} question={question} canHide={role === "MASTER_ADMIN" || role === "SYSTEM_ADMIN"} locale={locale} />
      ))}
    </ul>
  );
}

function QuestionRow({ question, canHide, locale }: { question: LmsStaffQuestion; canHide: boolean; locale: "en" | "bn" }) {
  const { t } = useLocale();
  const answer = useAnswerQuestion();
  const hide = useHideQuestion();
  const { toast } = useToast();
  const errorText = useErrorText();
  const [text, setText] = useState("");
  return (
    <li className="grid gap-3 rounded-card border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-meta text-muted">
          {pickTitle({ titleEn: question.itemTitleEn, titleBn: question.itemTitleBn }, locale)} · {question.authorName} · {formatDateTime(question.createdAt, locale)}
        </span>
        <span className="flex gap-2">
          {question.hidden ? <Pill tone="muted">{t("courses.staff.hidden")}</Pill> : null}
          {question.answers.length === 0 ? <Pill tone="warn">{t("courses.staff.unanswered")}</Pill> : null}
        </span>
      </div>
      <p className="text-body">{question.body}</p>
      {question.answers.map((a) => (
        <div key={a.id} className="rounded-control bg-bg p-3 text-body">
          <p className="text-meta font-semibold">{a.authorName} · {t(`courses.roles.${a.authorRole}`)}</p>
          <p className="mt-1">{a.body}</p>
        </div>
      ))}
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim()) return;
          answer.mutate(
            { id: question.id, body: text.trim() },
            {
              onSuccess: () => {
                setText("");
                toast({ title: t("courses.staff.answered"), tone: "ok" });
              },
              onError: (error) => toast({ title: errorText(error), tone: "danger" }),
            },
          );
        }}
      >
        <Field label={t("courses.staff.answer")}>
          <Textarea rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <div className="flex flex-wrap justify-between gap-2">
          {canHide ? (
            <Button variant="ghost" size="sm" loading={hide.isPending} onClick={() => hide.mutate({ id: question.id, hidden: !question.hidden })}>
              {question.hidden ? t("courses.staff.show") : t("courses.staff.hide")}
            </Button>
          ) : <span />}
          <Button type="submit" size="sm" disabled={!text.trim()} loading={answer.isPending}>{t("courses.staff.sendAnswer")}</Button>
        </div>
      </form>
    </li>
  );
}

/** Reviews (D18): approve, hide, or feature an approved review that has a comment. */
export function ReviewsTab({ courseId }: { courseId: string }) {
  const { t, locale } = useLocale();
  const reviews = useStaffCourseReviews(courseId);
  const moderate = useModerateReview();
  const { toast } = useToast();
  const errorText = useErrorText();
  if (reviews.isPending) return <Skeleton variant="rows" count={3} />;
  if (reviews.isError) return <ErrorState error={reviews.error} onRetry={() => void reviews.refetch()} />;
  const rows = reviews.data ?? [];
  if (rows.length === 0) return <EmptyState title={t("courses.staff.noReviews")} body={t("courses.staff.noReviewsBody")} />;
  const act = (id: string, status: "APPROVED" | "HIDDEN", featured?: boolean) =>
    moderate.mutate({ id, status, featured }, { onError: (error) => toast({ title: errorText(error), tone: "danger" }) });
  return (
    <ul className="grid gap-3">
      {rows.map((review) => (
        <li key={review.id} className="grid gap-2 rounded-card border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">{review.authorName}</span>
            <span className="flex items-center gap-2">
              <Pill tone={review.status === "APPROVED" ? "ok" : review.status === "PENDING" ? "warn" : "muted"}>{t(`courses.staff.reviewStatus.${review.status}`)}</Pill>
              <span className="text-meta text-muted">{formatDate(review.createdAt, locale, { year: "auto" })}</span>
            </span>
          </div>
          <Stars value={review.rating} label={`${review.rating}/5`} />
          {review.comment ? <p className="text-body">{review.comment}</p> : null}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {review.status !== "APPROVED" ? <Button size="sm" onClick={() => act(review.id, "APPROVED")}>{t("courses.staff.approve")}</Button> : null}
              {review.status !== "HIDDEN" ? <Button size="sm" variant="secondary" onClick={() => act(review.id, "HIDDEN")}>{t("courses.staff.hideReview")}</Button> : null}
            </div>
            {review.status === "APPROVED" && review.comment ? (
              <Switch showLabel id={`feature-${review.id}`} label={t("courses.staff.feature")} checked={review.featured} onCheckedChange={(on) => act(review.id, "APPROVED", on)} />
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Course announcements (plan section 6 and D17): every enrolled student sees them on the course page. */
export function AnnouncementsTab({ courseId }: { courseId: string }) {
  const { t, locale } = useLocale();
  const list = useCourseAnnouncements(courseId);
  const post = usePostAnnouncement(courseId);
  const { toast } = useToast();
  const errorText = useErrorText();
  const [draft, setDraft] = useState({ titleEn: "", titleBn: "", bodyEn: "", bodyBn: "" });
  const ready = Object.values(draft).every((v) => v.trim() !== "");
  return (
    <div className="grid gap-5">
      <form
        className="grid gap-3 rounded-card border border-border bg-card p-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          post.mutate(draft, {
            onSuccess: () => {
              setDraft({ titleEn: "", titleBn: "", bodyEn: "", bodyBn: "" });
              toast({ title: t("courses.staff.announced"), tone: "ok" });
            },
            onError: (error) => toast({ title: errorText(error), tone: "danger" }),
          });
        }}
      >
        <Field label={t("courses.staff.titleEn")}><TextInput value={draft.titleEn} onChange={(e) => setDraft({ ...draft, titleEn: e.target.value })} /></Field>
        <Field label={t("courses.staff.titleBn")}><TextInput value={draft.titleBn} onChange={(e) => setDraft({ ...draft, titleBn: e.target.value })} /></Field>
        <Field label={t("courses.staff.bodyEn")}><Textarea rows={3} value={draft.bodyEn} onChange={(e) => setDraft({ ...draft, bodyEn: e.target.value })} /></Field>
        <Field label={t("courses.staff.bodyBn")}><Textarea rows={3} value={draft.bodyBn} onChange={(e) => setDraft({ ...draft, bodyBn: e.target.value })} /></Field>
        <div className="sm:col-span-2 flex justify-end">
          <Button type="submit" disabled={!ready} loading={post.isPending}>{t("courses.staff.announce")}</Button>
        </div>
      </form>
      {list.isPending ? (
        <Skeleton variant="rows" count={2} />
      ) : (list.data ?? []).length === 0 ? (
        <p className="text-body text-muted">{t("courses.staff.noAnnouncements")}</p>
      ) : (
        <ul className="grid gap-2">
          {(list.data ?? []).map((a) => (
            <li key={a.id} className="grid gap-1 rounded-card border border-border bg-card p-3">
              <span className="font-semibold">{pickTitle(a, locale)}</span>
              <span className="text-body">{locale === "bn" ? a.bodyBn : a.bodyEn}</span>
              <span className="text-meta text-muted">{formatDateTime(a.createdAt, locale)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
