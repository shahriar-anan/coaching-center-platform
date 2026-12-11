"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarPlus, ChevronDown } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { addDays, dhakaToday } from "@/lib/api/lms/money";
import type { LmsCourseDetail, LmsItemView, LmsRoutineRow } from "@/lib/api/lms/types";
import { formatDate, formatTime, pickTitle } from "@/lib/format";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { fx } from "@/components/ui/fx";
import { IconButton } from "@/components/ui/icon-button";
import { useServerNow } from "@/lib/time/clock";
import { Pill, type PillTone } from "@/components/ui/pill";
import { buildIcs, downloadIcs } from "@/components/student/catalog/catalog-helpers";
import { learnPath } from "@/components/lms/shared/lms-common";
import { CoursePdf } from "./course-pdf";

/** One dated item of the routine, with the item it stands for and when it ends. */
type Line = { row: LmsRoutineRow; item: LmsItemView | null; start: number; end: number; liveNow: boolean };

/** A day of the routine. */
type Band = { key: string; title: string; lines: Line[] };

/** A class runs for its length (an hour when none is given); an exam for its window; a PDF is a moment. */
function endOf(row: LmsRoutineRow, item: LmsItemView | null): number {
  const start = Date.parse(row.at);
  if (item?.kind === "EXAM" && item.exam?.endAt) return Date.parse(item.exam.endAt);
  if (row.kind === "CLASS") return start + (item?.durationMinutes ?? 60) * 60_000;
  return start;
}

function timeText(line: Line, locale: "en" | "bn"): string {
  const start = formatTime(line.row.at, locale);
  return line.end > line.start ? `${start} – ${formatTime(new Date(line.end).toISOString(), locale)}` : start;
}

/** The type of a row: a class, a live class, an exam (MCQ or written), or a PDF. */
function TypeCell({ line }: { line: Line }) {
  const { t } = useLocale();
  if (line.row.kind === "CLASS") {
    return <Pill tone={line.row.live ? "warn" : "accent"}>{line.row.live ? t("courses.routine.liveClass") : t("courses.kinds.CLASS")}</Pill>;
  }
  if (line.row.kind === "EXAM") {
    const type = line.item?.exam?.type;
    return <Pill tone="muted">{type === "MCQ" ? t("courses.routine.mcq") : type === "WRITTEN" ? t("courses.routine.written") : t("courses.kinds.EXAM")}</Pill>;
  }
  return <Pill tone="muted">{t("courses.kinds.MATERIAL")}</Pill>;
}

/** Where the student stands with the row: live now, done, open, not open yet, or locked. */
function StatusCell({ line }: { line: Line }) {
  const { t } = useLocale();
  if (line.liveNow) return <Pill tone="warn" pulse>{t("courses.routine.liveNow")}</Pill>;
  const item = line.item;
  if (!item) return <span className="text-muted">—</span>;
  const map: Record<string, [PillTone, string]> = {
    OPEN: item.done ? ["ok", t("courses.item.done")] : ["accent", t("courses.routine.open")],
    SOON: ["muted", t("courses.routine.upcoming")],
    SIGN_IN: ["accent", t("courses.item.free")],
    BUY: ["muted", t("courses.item.locked")],
    OVERDUE: ["danger", t("courses.item.locked")],
    ENDED: ["muted", t("courses.item.ended")],
  };
  const [tone, label] = map[item.state];
  return <Pill tone={tone}>{label}</Pill>;
}

function NameCell({ courseId, line }: { courseId: string; line: Line }) {
  const { locale } = useLocale();
  const title = pickTitle(line.row, locale);
  const openable = line.item && (line.item.state === "OPEN" || line.item.state === "SIGN_IN" || line.item.state === "OVERDUE");
  return openable ? (
    <Link href={learnPath(courseId, line.row.itemId)} className="font-semibold text-text underline-offset-4 hover:underline">
      {title}
    </Link>
  ) : (
    <span className="font-semibold">{title}</span>
  );
}

function CalendarButton({ courseId, courseTitle, line, now }: { courseId: string; courseTitle: string; line: Line; now: number }) {
  const { t } = useLocale();
  if (line.end <= line.start || line.end < now) return null;
  return (
    <IconButton
      label={t("courses.routine.addCalendar")}
      icon={<CalendarPlus className="size-5" />}
      onClick={() =>
        downloadIcs(
          `class-${line.row.itemId}.ics`,
          buildIcs({
            id: line.row.itemId,
            title: `${pickTitle(line.row, "en")} · ${courseTitle}`,
            start: line.row.at,
            end: new Date(line.end).toISOString(),
            url: `${window.location.origin}${learnPath(courseId, line.row.itemId)}`,
          }),
        )
      }
    />
  );
}

/**
 * The course routine as a timetable (as the exam routine): a band per day (Today and Tomorrow by name), a row per class, exam or PDF
 * with its time, name, type and the student's status, and a calendar button for what is still to come. Days already past fold away
 * under "Earlier". On a phone each row is a compact card under its day. The month's routine PDF, when there is one, sits on top.
 */
export function CourseRoutine({ course }: { course: LmsCourseDetail }) {
  const { t, locale } = useLocale();
  const [showEarlier, setShowEarlier] = useState(false);
  const now = useServerNow(30_000);
  const today = dhakaToday(now);
  const tomorrow = addDays(today, 1);
  const items = new Map(course.sections.flatMap((s) => s.items).map((i) => [i.id, i]));
  const courseTitle = pickTitle(course, "en");

  const lines: Line[] = course.routine.map((row) => {
    const item = items.get(row.itemId) ?? null;
    const start = Date.parse(row.at);
    const end = endOf(row, item);
    return { row, item, start, end, liveNow: row.kind !== "MATERIAL" && start <= now && now < Math.max(end, start + 60_000) };
  });

  const byDay = new Map<string, Line[]>();
  for (const line of lines) {
    const day = dhakaToday(line.start);
    byDay.set(day, [...(byDay.get(day) ?? []), line]);
  }
  const days = [...byDay.keys()].sort();
  const band = (day: string): Band => ({
    key: day,
    title:
      day === today
        ? t("courses.routine.today")
        : day === tomorrow
          ? t("courses.routine.tomorrow")
          : formatDate(`${day}T06:00:00Z`, locale, { weekday: true, year: "auto" }),
    lines: byDay.get(day) ?? [],
  });
  const coming = days.filter((d) => d >= today).map(band);
  const earlier = days.filter((d) => d < today).map(band);
  const bands = showEarlier ? [...earlier, ...coming] : coming;

  return (
    <div className="grid gap-4">
      {course.routinePdf ? (
        <CoursePdf path={`/api/v1/lms/courses/${course.id}/routine.pdf`} name={course.routinePdf.name} byteSize={course.routinePdf.byteSize} downloadable />
      ) : null}

      {lines.length === 0 ? (
        <EmptyState title={t("courses.routine.none")} />
      ) : (
        <>
          {earlier.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowEarlier((v) => !v)}
              aria-expanded={showEarlier}
              className={cn(
                "inline-flex min-h-10 items-center gap-1.5 justify-self-start text-label font-semibold text-text-accent",
                fx.transition,
                fx.tint,
                fx.press,
              )}
            >
              <ChevronDown aria-hidden="true" className={cn("size-4 transition", showEarlier && "rotate-180")} />
              {showEarlier
                ? t("courses.routine.hideEarlier")
                : t("courses.routine.showEarlier", { count: String(earlier.reduce((n, b) => n + b.lines.length, 0)) })}
            </button>
          ) : null}

          {bands.length === 0 ? (
            <p className="text-body text-muted">{t("courses.routine.nothingAhead")}</p>
          ) : (
            <>
              {/* Desktop: one timetable. */}
              <div className="hidden overflow-hidden rounded-card border border-border bg-card md:block">
                <table className="w-full border-collapse text-body">
                  <thead className="bg-bg text-meta text-muted">
                    <tr>
                      <th scope="col" className="w-48 px-4 py-3 text-start font-semibold">{t("courses.routine.colTime")}</th>
                      <th scope="col" className="px-4 py-3 text-start font-semibold">{t("courses.routine.colItem")}</th>
                      <th scope="col" className="w-32 px-4 py-3 text-start font-semibold">{t("courses.routine.colType")}</th>
                      <th scope="col" className="w-32 px-4 py-3 text-start font-semibold">{t("courses.routine.colStatus")}</th>
                      <th scope="col" className="w-14 px-2 py-3">
                        <span className="sr-only">{t("courses.routine.addCalendar")}</span>
                      </th>
                    </tr>
                  </thead>
                  {bands.map((b) => (
                    <tbody key={b.key} className={cn(b.key < today && "opacity-70")}>
                      <tr>
                        <th scope="colgroup" colSpan={5} className="border-y border-border bg-field px-4 py-2 text-start text-label font-semibold text-text">
                          {b.title}
                        </th>
                      </tr>
                      {b.lines.map((line) => (
                        <tr key={line.row.itemId} className={cn("border-b border-border/60 last:border-0", line.liveNow && "bg-warn/5")}>
                          <td className="whitespace-nowrap px-4 py-3 align-middle font-semibold tabular-nums text-muted">{timeText(line, locale)}</td>
                          <td className="px-4 py-3 align-middle">
                            <NameCell courseId={course.id} line={line} />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <TypeCell line={line} />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <StatusCell line={line} />
                          </td>
                          <td className="px-2 py-3 text-end align-middle">
                            <CalendarButton courseId={course.id} courseTitle={courseTitle} line={line} now={now} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  ))}
                </table>
              </div>

              {/* Phone: a card per row under its day. */}
              <div className="grid gap-5 md:hidden">
                {bands.map((b) => (
                  <section key={b.key} aria-label={b.title} className={cn(b.key < today && "opacity-70")}>
                    <h3 className="mb-2 text-label font-semibold text-muted">{b.title}</h3>
                    <ul className="grid gap-2">
                      {b.lines.map((line) => (
                        <li key={line.row.itemId} className={cn("grid gap-2 rounded-card border border-border bg-card p-4", line.liveNow && "border-warn/50 bg-warn/5")}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-meta font-semibold tabular-nums text-muted">{timeText(line, locale)}</span>
                            <StatusCell line={line} />
                          </div>
                          <NameCell courseId={course.id} line={line} />
                          <div className="flex items-center justify-between gap-2">
                            <TypeCell line={line} />
                            <CalendarButton courseId={course.id} courseTitle={courseTitle} line={line} now={now} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
