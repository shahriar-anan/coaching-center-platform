"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileText,
  Lock,
  MessageCircle,
  Trash2,
} from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { isNotFoundError } from "@/lib/api/errors";
import {
  useAskQuestion,
  useDeleteQuestion,
  useLmsCourse,
  useLmsItem,
  useLmsQuestions,
  useLmsRefresh,
  useMarkDone,
} from "@/lib/api/lms/hooks";
import { lmsBlob } from "@/lib/api/lms/request";
import type { LmsItemDetail, LmsItemView } from "@/lib/api/lms/types";
import { formatDate, formatDateTime, formatDuration, formatMoney, formatNumber, pickText, pickTitle } from "@/lib/format";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { fx } from "@/components/ui/fx";
import { NotFoundState } from "@/components/ui/not-found-state";
import { Pill } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/lib/auth/session-context";
import { useToast } from "@/components/ui/toast";
import { examPath, modulePath } from "@/components/student/catalog/catalog-helpers";
import { coursePath, learnPath, useErrorText } from "@/components/lms/shared/lms-common";
import { CoursePdf } from "./course-pdf";
import { VideoPlayer } from "./video-player";

/**
 * The player column: never so wide that the 16:9 picture plus the player's controls and watermark strip run below the screen.
 * The shell gives this page a wide frame with no side menu (student-shell.tsx, LEARN_PATH).
 */
const PLAYER_CAP = "w-full max-w-[calc((100dvh_-_16rem)*16/9)]";

/**
 * `/courses/[id]/learn/[itemId]`: one class, PDF or exam of a course (plan section 10, layout of 25 Nov). From desktop width the page
 * has two columns: the player with the Next button under it on the left, and what belongs to this class on the right (Mark as done,
 * Questions, the teacher's notes, the class PDFs). On a phone the right column follows the Next button. The course contents and the
 * money live on the course page; here a slim line appears only when an instalment needs paying soon.
 */
export function LearnPage({ itemId }: { itemId: string }) {
  const { t } = useLocale();
  const { session } = useSession();
  const query = useLmsItem(itemId);

  if (session.status === "anonymous") {
    return (
      <EmptyState
        title={t("courses.errors.signIn")}
        action={<Button href={`/login?next=${encodeURIComponent(typeof window === "undefined" ? "/courses" : window.location.pathname)}`}>{t("courses.page.signInFree")}</Button>}
      />
    );
  }
  if (query.isPending) {
    return (
      <>
        <Skeleton variant="text" count={2} />
        <div className={cn(PLAYER_CAP, "mt-3 aspect-video animate-pulse rounded-card bg-border")} />
      </>
    );
  }
  if (query.isError && isNotFoundError(query.error)) {
    return (
      <>
        <NotFoundState title={t("courses.notFound")} body={t("courses.notFoundBody")} backHref="/courses" backLabel={t("courses.backToCourses")} />
      </>
    );
  }
  if (!query.data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <LearnBody data={query.data} />;
}

function LearnBody({ data }: { data: LmsItemDetail }) {
  const { t, locale } = useLocale();
  const refresh = useLmsRefresh();
  // useLmsRefresh returns a new function on every render: the player gets one stable callback that calls the latest one.
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);
  const onProgress = useCallback(() => void refreshRef.current(), []);
  const [qaOpen, setQaOpen] = useState(false);
  const item = data.item;
  const all = data.sections.flatMap((section) => section.items);
  const position = all.findIndex((i) => i.id === item.id) + 1;
  const counted = all.filter((i) => i.kind !== "EXAM");
  const doneCount = counted.filter((i) => i.done).length;
  const next = data.nextId ? all.find((i) => i.id === data.nextId) ?? null : null;
  const previous = data.previousId ? all.find((i) => i.id === data.previousId) ?? null : null;
  const courseTitle = pickTitle({ titleEn: data.courseTitleEn, titleBn: data.courseTitleBn }, locale);
  const title = pickTitle(item, locale);
  const open = item.state === "OPEN";
  const hasQa = item.kind === "CLASS" && open;
  const canMark = open && item.kind !== "EXAM";
  const notes = open ? pickText({ notesEn: data.notesEn, notesBn: data.notesBn }, "notes", locale) : "";
  const files = open && item.kind === "CLASS" ? data.attachments : [];
  const hasSide = canMark || hasQa || Boolean(notes) || files.length > 0;

  return (
    <>
      <div className="grid gap-4">
        {/* One slim line: the way back to the course, and where this item sits in it. */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-meta">
          <Link href={coursePath(data.courseId)} className="inline-flex min-h-9 min-w-0 items-center gap-1.5 font-semibold text-text-accent hover:underline">
            <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
            <span className="truncate">{courseTitle}</span>
          </Link>
          <span className="tabular-nums text-muted">
            {t("courses.learn.position", { n: formatNumber(position, locale), total: formatNumber(all.length, locale) })}
            {" · "}
            {t("courses.progress", { done: formatNumber(doneCount, locale), total: formatNumber(counted.length, locale) })}
          </span>
        </div>

        <header className="grid gap-1">
          <h1 className="text-xl font-extrabold leading-tight tracking-tight md:text-2xl">{title}</h1>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-muted">
            <span>{t(`courses.kinds.${item.kind}`)}</span>
            {item.kind === "CLASS" && item.durationMinutes ? <span>· {formatDuration(item.durationMinutes, locale)}</span> : null}
            {item.live ? <Pill tone="accent">{t("courses.item.live")}</Pill> : null}
            {item.free ? <Pill tone="muted">{t("courses.item.free")}</Pill> : null}
          </p>
        </header>

        <MoneyLine courseId={data.courseId} />

        <div className={cn("grid items-start gap-5", hasSide && "lg:grid-cols-[minmax(0,1fr)_340px]")}>
          {/* Left: the item, and the way on. */}
          <div className="grid min-w-0 gap-3">
            <div className={PLAYER_CAP}>
              {open ? (
                <Stage data={data} nextTitle={next ? pickTitle(next, locale) : null} onProgress={onProgress} />
              ) : (
                <LockedStage data={data} />
              )}
            </div>
            <div className={PLAYER_CAP}>
              <NextRow data={data} next={next} previous={previous} />
            </div>
          </div>

          {/* Right: what belongs to this class. It stays in view while the page scrolls. */}
          {hasSide ? (
            <aside aria-label={t("courses.learn.sideLabel")} className="grid min-w-0 content-start gap-4 lg:sticky lg:top-20">
              {canMark || hasQa ? <SideActions data={data} canMark={canMark} onQuestions={hasQa ? () => setQaOpen(true) : null} /> : null}

              {notes ? (
                <section aria-labelledby="class-notes" className="grid gap-2 rounded-card border border-border bg-card p-4">
                  <h2 id="class-notes" className="font-bold">{t("courses.learn.notes")}</h2>
                  <p className="whitespace-pre-line text-body">{notes}</p>
                </section>
              ) : null}

              {files.length > 0 ? (
                <section aria-labelledby="class-files" className="grid gap-2 rounded-card border border-border bg-card p-4">
                  <h2 id="class-files" className="font-bold">{t("courses.learn.materials")}</h2>
                  <ul className="grid gap-2">
                    {files.map((file) => (
                      <FileRow
                        key={file.index}
                        path={`/api/v1/me/lms/items/${item.id}/file?attachment=${file.index}`}
                        name={file.name}
                        byteSize={file.byteSize}
                        downloadable={file.downloadable}
                      />
                    ))}
                  </ul>
                </section>
              ) : null}
            </aside>
          ) : null}
        </div>
      </div>

      {hasQa ? (
        <Dialog open={qaOpen} onOpenChange={setQaOpen} title={t("courses.qa.title")} className="sm:max-w-2xl">
          <QaPanel itemId={item.id} canAsk={data.canAsk} />
        </Dialog>
      ) : null}
    </>
  );
}

/** A one-line reminder when an instalment is due soon or owed: the content still opens, but it will lock (D7). */
function MoneyLine({ courseId }: { courseId: string }) {
  const { t, locale } = useLocale();
  const course = useLmsCourse(courseId);
  const enrolment = course.data?.enrolment;
  if (!enrolment || !enrolment.nextDue || (enrolment.status !== "DUE_SOON" && enrolment.status !== "OVERDUE")) return null;
  const owed = enrolment.status === "OVERDUE";
  return (
    <p
      role="status"
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-control border px-3 py-2 text-body",
        owed ? "border-danger/40 bg-danger/10" : "border-warn/50 bg-warn/10",
      )}
    >
      <AlertTriangle aria-hidden="true" className={cn("size-4 shrink-0", owed ? "text-danger" : "text-warn")} />
      <span className="min-w-0 flex-1">
        {owed
          ? t("courses.learn.owedLine", { amount: formatMoney(enrolment.nextDue.amount, locale) ?? "", date: formatDate(enrolment.locksOn ?? "", locale, { year: "auto" }) })
          : t("courses.learn.dueLine", { amount: formatMoney(enrolment.nextDue.amount, locale) ?? "", date: formatDate(enrolment.nextDue.dueOn, locale, { year: "auto" }) })}
      </span>
      <Link href={coursePath(courseId)} className="font-semibold text-text-accent underline">
        {t("courses.learn.payNow")}
      </Link>
    </p>
  );
}

/** The item when the student may open it: the player, the PDF or the exam card. */
function Stage({ data, nextTitle, onProgress }: { data: LmsItemDetail; nextTitle: string | null; onProgress: () => void }) {
  const { t, locale } = useLocale();
  const item = data.item;
  if (item.kind === "CLASS") {
    return (
      <VideoPlayer
        itemId={item.id}
        title={pickTitle(item, locale)}
        nextHref={data.nextId ? learnPath(data.courseId, data.nextId) : null}
        nextTitle={nextTitle}
        onProgress={onProgress}
      />
    );
  }
  if (item.kind === "MATERIAL" && item.pdf) {
    return <CoursePdf path={`/api/v1/me/lms/items/${item.id}/file`} name={item.pdf.name} byteSize={item.pdf.byteSize} downloadable={item.pdf.downloadable} startOpen />;
  }
  if (item.kind === "EXAM" && item.exam) {
    const exam = item.exam;
    const href = exam.scope === "PACKAGE" ? modulePath(exam.type === "WRITTEN" ? "written" : "mcq", exam.id) : examPath(exam.id);
    return (
      <section className="grid justify-items-center gap-3 rounded-card border border-border bg-card px-5 py-10 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-accent/15 text-accent">
          <ClipboardCheck aria-hidden="true" className="size-7" />
        </span>
        <p className="text-card-title font-bold">{pickTitle({ titleEn: exam.titleEn, titleBn: exam.titleBn }, locale)}</p>
        <p className="text-body text-muted">
          {exam.liveAt ? t("courses.learn.examWindow", { when: formatDateTime(exam.liveAt, locale) }) : t("courses.learn.examAnytime")}
        </p>
        <Button href={href}>{t("courses.learn.openExam")}</Button>
        <p className="text-meta text-muted">{t("courses.learn.examRules")}</p>
      </section>
    );
  }
  return null;
}

/** Why the item is locked, in the player's place and shape, with the one step that opens it (plan section 6). */
function LockedStage({ data }: { data: LmsItemDetail }) {
  const { t, locale } = useLocale();
  const item = data.item;
  const state = item.state;
  const loginHref = `/login?next=${encodeURIComponent(learnPath(data.courseId, item.id))}`;
  const body =
    state === "SOON" && item.availableFrom
      ? t("courses.locked.SOON.body", { when: formatDateTime(item.availableFrom, locale) })
      : t(`courses.locked.${state}.body`);
  return (
    <section className="relative flex aspect-video w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-card bg-gradient-to-br from-band via-band to-accent/50 p-6 text-center text-on-band">
      <span className="flex size-14 items-center justify-center rounded-full bg-on-band/10">
        <Lock aria-hidden="true" className="size-6" />
      </span>
      <p className="text-card-title font-bold">{t(`courses.locked.${state}.title`)}</p>
      <p className="max-w-lg text-body text-on-band/80">{body}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {state === "SIGN_IN" ? <Button href={loginHref}>{t("courses.locked.SIGN_IN.action")}</Button> : null}
        {state === "BUY" ? <Button href={coursePath(data.courseId)}>{t("courses.locked.BUY.action")}</Button> : null}
        {state === "OVERDUE" ? <Button href={coursePath(data.courseId)}>{t("courses.locked.payAction")}</Button> : null}
        {state === "ENDED" ? <Button href={`${coursePath(data.courseId)}/checkout`}>{t("courses.page.buyAgain")}</Button> : null}
      </div>
    </section>
  );
}

/** The way on, under the player: Previous as a small link, and Next with the next item's title. */
function NextRow({ data, next, previous }: { data: LmsItemDetail; next: LmsItemView | null; previous: LmsItemView | null }) {
  const { t, locale } = useLocale();
  return (
    <nav aria-label={t("courses.learn.stepNav")} className="flex min-w-0 items-center justify-between gap-3">
      {previous ? (
        <Button variant="ghost" size="sm" href={learnPath(data.courseId, previous.id)}>
          <ChevronLeft aria-hidden="true" className="size-4" />
          {t("courses.learn.previous")}
        </Button>
      ) : (
        <span />
      )}
      {next ? (
        <Link
          href={learnPath(data.courseId, next.id)}
          className="group flex min-h-12 min-w-0 items-center gap-3 rounded-control bg-accent px-4 py-2 text-on-accent transition hover:opacity-90 sm:max-w-md"
        >
          <span className="grid min-w-0 text-start">
            <span className="text-meta font-semibold uppercase tracking-wide opacity-80">
              {next.state === "SOON" && next.availableFrom
                ? t("courses.learn.nextOpens", { when: formatDateTime(next.availableFrom, locale) })
                : t(`courses.learn.next_${next.kind}`)}
            </span>
            <span className="truncate font-bold">{pickTitle(next, locale)}</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 transition group-hover:translate-x-0.5" />
        </Link>
      ) : (
        <span className="text-meta text-muted">{t("courses.learn.lastItem")}</span>
      )}
    </nav>
  );
}

/** Mark as done and Questions, at the top of the side column. */
function SideActions({ data, canMark, onQuestions }: { data: LmsItemDetail; canMark: boolean; onQuestions: (() => void) | null }) {
  const { t, locale } = useLocale();
  const item = data.item;
  const markDone = useMarkDone(item.id);
  const questions = useLmsQuestions(item.id, onQuestions !== null);
  const { toast } = useToast();
  const count = questions.data?.questions.length ?? 0;
  return (
    <div className="grid gap-2 rounded-card border border-border bg-card p-3">
      {canMark ? (
        item.done ? (
          <span className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-control bg-ok/10 text-body font-semibold text-ok-text">
            <CheckCircle2 aria-hidden="true" className="size-4" />
            {t("courses.item.done")}
          </span>
        ) : (
          <Button
            variant="secondary"
            fullWidth
            loading={markDone.isPending}
            onClick={() => markDone.mutate(true, { onSuccess: () => toast({ title: t("courses.learn.markedDone"), tone: "ok" }) })}
          >
            <CheckCircle2 aria-hidden="true" className="size-4" />
            {t("courses.learn.markDone")}
          </Button>
        )
      ) : null}
      {onQuestions ? (
        <Button variant="secondary" fullWidth onClick={onQuestions}>
          <MessageCircle aria-hidden="true" className="size-4" />
          {t("courses.learn.questions")}
          {count > 0 ? <span className="rounded-full bg-accent/15 px-2 text-meta font-semibold tabular-nums">{formatNumber(count, locale)}</span> : null}
        </Button>
      ) : null}
    </div>
  );
}

/** One PDF of the class in the side column. It opens in a large dialog, since the column is too narrow to read a page in. */
function FileRow({ path, name, byteSize, downloadable }: { path: string; name: string; byteSize: number; downloadable: boolean }) {
  const { t, locale } = useLocale();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const size =
    byteSize >= 1_000_000
      ? `${formatNumber(Math.round(byteSize / 100_000) / 10, locale)} MB`
      : `${formatNumber(Math.max(1, Math.round(byteSize / 1000)), locale)} KB`;

  async function download() {
    setSaving(true);
    try {
      const url = URL.createObjectURL(await lmsBlob(path));
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="flex items-center gap-1 rounded-control border border-border p-1.5">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-control px-1.5 text-start hover:bg-bg", fx.transition, fx.press)}
      >
        <FileText aria-hidden="true" className="size-5 shrink-0 text-accent" />
        <span className="grid min-w-0">
          <span className="truncate text-body font-semibold">{name}</span>
          <span className="text-meta text-muted">PDF · {size}</span>
        </span>
      </button>
      {downloadable ? (
        <Button variant="ghost" size="sm" loading={saving} onClick={() => void download()}>
          <Download aria-hidden="true" className="size-4" />
          <span className="sr-only">{t("courses.pdf.download")}</span>
        </Button>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen} title={name} className="sm:max-w-5xl">
        {open ? <PdfViewer load={(options) => lmsBlob(path, options)} cacheKey={path} fileKind="other" label={name} /> : null}
      </Dialog>
    </li>
  );
}

/** Questions on a class (D16), in a dialog: ask, read every student's questions and the answers, delete your own unanswered one. */
function QaPanel({ itemId, canAsk }: { itemId: string; canAsk: boolean }) {
  const { t, locale } = useLocale();
  const list = useLmsQuestions(itemId, true);
  const ask = useAskQuestion(itemId);
  const remove = useDeleteQuestion(itemId);
  const errorText = useErrorText();
  const { toast } = useToast();
  const [text, setText] = useState("");
  const left = list.data?.remainingToday ?? 10;
  return (
    <div className="grid gap-4">
      {canAsk ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!text.trim()) return;
            ask.mutate(text.trim(), {
              onSuccess: () => {
                setText("");
                toast({ title: t("courses.qa.sent"), tone: "ok" });
              },
              onError: (error) => toast({ title: errorText(error), tone: "danger" }),
            });
          }}
        >
          <Field label={t("courses.qa.ask")} hint={`${t("courses.qa.hint", { left: formatNumber(left, locale) })} · ${t("courses.qa.count", { used: formatNumber(text.length, locale), max: formatNumber(1000, locale) })}`}>
            <Textarea rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={!text.trim() || left === 0} loading={ask.isPending}>
              {t("courses.qa.send")}
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-meta text-muted">{t("courses.qa.lockedNote")}</p>
      )}
      {list.isPending ? (
        <Skeleton variant="rows" count={2} />
      ) : (list.data?.questions ?? []).length === 0 ? (
        <EmptyState title={t("courses.qa.none")} body={t("courses.qa.noneBody")} />
      ) : (
        <ul className="grid max-h-[55dvh] gap-3 overflow-y-auto pe-1">
          {(list.data?.questions ?? []).map((q) => (
            <li key={q.id} className={cn("grid gap-2 rounded-control border border-border p-3", q.hidden && "opacity-60")}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-meta text-muted">
                <span>
                  {q.mine ? t("courses.qa.you") : q.authorName} · {formatDateTime(q.createdAt, locale)}
                </span>
                {q.hidden ? <Pill tone="muted">{t("courses.qa.hidden")}</Pill> : null}
                {q.mine && q.answers.length === 0 ? (
                  <Button variant="ghost" size="sm" aria-label={t("courses.qa.delete")} loading={remove.isPending} onClick={() => remove.mutate(q.id)}>
                    <Trash2 aria-hidden="true" className="size-4" />
                  </Button>
                ) : null}
              </div>
              <p className="text-body">{q.body}</p>
              {q.answers.map((a) => (
                <div key={a.id} className="rounded-control bg-bg p-3 text-body">
                  <p className="text-meta font-semibold">
                    {a.authorName} · {t(`courses.roles.${a.authorRole}`)}
                  </p>
                  <p className="mt-1">{a.body}</p>
                </div>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
