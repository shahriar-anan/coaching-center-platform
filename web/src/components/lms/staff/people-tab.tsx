"use client";

import { useLocale } from "@/i18n/locale-context";
import { formatDateTime, formatDuration, pickTitle } from "@/lib/format";
import { useStaffInstructors } from "@/lib/api/lms/staff";
import type { LmsCourseDraft } from "@/lib/api/lms/types";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LmsFileDrop } from "@/components/lms/shared/lms-file-drop";
import { Switch } from "@/components/ui/switch";
import type { DraftProps } from "./course-editor";

const MAX_PDF = 25 * 1024 * 1024;

/**
 * The People tab: who teaches the course (display profiles, kept under Course instructors), and the optional routine PDF. The dated
 * routine list builds itself from the items with a date (D12).
 */
export function PeopleTab({ draft, setDraft, readOnly }: DraftProps) {
  const { t, locale } = useLocale();
  const instructors = useStaffInstructors();
  const toggle = (id: string, on: boolean) =>
    setDraft({ ...draft, instructorIds: on ? [...draft.instructorIds, id] : draft.instructorIds.filter((x) => x !== id) });
  return (
    <div className="grid gap-5">
      <section className="grid gap-3 rounded-card border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-card-title font-bold">{t("courses.staff.teachers")}</h2>
          <Button variant="ghost" size="sm" href="/staff/courses/instructors">{t("courses.staff.manageInstructors")}</Button>
        </div>
        {(instructors.data ?? []).length === 0 && instructors.isSuccess ? (
          <EmptyState title={t("courses.staff.noInstructors")} body={t("courses.staff.noInstructorsBody")} />
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {(instructors.data ?? []).map((person) => (
              <li key={person.id}>
                <Switch
                  showLabel
                  id={`teacher-${person.id}`}
                  label={`${pickTitle({ titleEn: person.nameEn, titleBn: person.nameBn }, locale)}${person.userName ? ` · ${t("courses.staff.linkedAccount")}` : ""}`}
                  checked={draft.instructorIds.includes(person.id)}
                  disabled={readOnly}
                  onCheckedChange={(on) => toggle(person.id, on)}
                />
              </li>
            ))}
          </ul>
        )}
        <p className="text-meta text-muted">{t("courses.staff.teachersHint")}</p>
      </section>

      <section className="grid gap-3 rounded-card border border-border bg-card p-4">
        <h2 className="text-card-title font-bold">{t("courses.staff.routinePdf")}</h2>
        <p className="text-meta text-muted">{t("courses.staff.routinePdfHint")}</p>
        {readOnly ? null : (
          <LmsFileDrop
            kind="PDF"
            accept="pdf"
            maxBytes={MAX_PDF}
            id="routine-file"
            file={draft.routinePdf ? { name: draft.routinePdf.name, size: draft.routinePdf.byteSize } : undefined}
            onUploaded={(uploaded) =>
              setDraft((current) => ({ ...current, routinePdf: { name: uploaded.name, byteSize: uploaded.byteSize, downloadable: true, storedName: uploaded.storedName } }))
            }
          />
        )}
        {draft.routinePdf && !readOnly ? (
          <div>
            <Button variant="ghost" size="sm" onClick={() => setDraft({ ...draft, routinePdf: null })}>{t("courses.staff.removeRoutine")}</Button>
          </div>
        ) : null}
      </section>

      <RoutineList draft={draft} />
    </div>
  );
}

/** The routine as students see it: every item with a date, in order (D11, D12). */
function RoutineList({ draft }: { draft: LmsCourseDraft }) {
  const { t, locale } = useLocale();
  const rows = draft.sections
    .flatMap((s) => s.items.map((item) => ({ item, at: item.kind === "EXAM" ? item.exam?.liveAt ?? item.availableFrom : item.availableFrom })))
    .filter((row): row is { item: (typeof row)["item"]; at: string } => Boolean(row.at))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return (
    <section className="grid gap-3 rounded-card border border-border bg-card p-4">
      <h2 className="text-card-title font-bold">{t("courses.staff.routineList")}</h2>
      {rows.length === 0 ? (
        <p className="text-body text-muted">{t("courses.staff.routineEmpty")}</p>
      ) : (
        <ol className="grid gap-2">
          {rows.map(({ item, at }) => (
            <li key={item.id} className="flex flex-wrap justify-between gap-2 rounded-control bg-bg px-3 py-2 text-body">
              <span className="font-semibold">{pickTitle(item, locale)}</span>
              <span className="text-meta text-muted">
                {formatDateTime(at, locale, { weekday: true })} · {t(`courses.kinds.${item.kind}`)}
                {item.durationMinutes ? ` · ${formatDuration(item.durationMinutes, locale)}` : ""}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
