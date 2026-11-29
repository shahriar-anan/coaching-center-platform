"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, FileText, PlayCircle, Pencil, ClipboardCheck, Radio, Trash2 } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatDateTime, formatDuration, formatNumber, pickTitle } from "@/lib/format";
import type { LmsItemDraft, LmsItemKind, LmsSectionDraft } from "@/lib/api/lms/types";
import { newLmsId } from "@/lib/api/lms/ids";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Pill } from "@/components/ui/pill";
import { TextInput } from "@/components/ui/text-input";
import { ItemDialog, newItem } from "./item-dialog";
import type { DraftProps } from "./course-editor";

const KIND_ICON = { CLASS: PlayCircle, EXAM: ClipboardCheck, MATERIAL: FileText } as const;

function move<T>(list: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** The Content tab: sections in order, and the items in each (plan section 11). Order changes use the arrows, which work on every device. */
export function ContentTab({ draft, setDraft, readOnly }: DraftProps) {
  const { t, locale } = useLocale();
  const [editing, setEditing] = useState<{ sectionId: string; item: LmsItemDraft; isNew: boolean } | null>(null);
  const [removing, setRemoving] = useState<{ sectionId: string; item: LmsItemDraft } | null>(null);
  const sections = draft.sections;
  const put = (next: LmsSectionDraft[]) => setDraft({ ...draft, sections: next });
  const putSection = (index: number, patch: Partial<LmsSectionDraft>) => put(sections.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  /** Puts the item back where it was, or moves it to the end of the section picked in the dialog. */
  function saveItem(from: string, to: string, item: LmsItemDraft, isNew: boolean) {
    put(
      sections.map((section) => {
        if (!isNew && from === to && section.id === from) return { ...section, items: section.items.map((i) => (i.id === item.id ? item : i)) };
        if (from !== to && section.id === from) return { ...section, items: section.items.filter((i) => i.id !== item.id) };
        if ((isNew || from !== to) && section.id === to) return { ...section, items: [...section.items, item] };
        return section;
      }),
    );
    setEditing(null);
  }

  return (
    <div className="grid gap-4">
      {sections.length === 0 ? <EmptyState title={t("courses.staff.noSections")} body={t("courses.staff.noSectionsBody")} /> : null}

      {sections.map((section, sectionIndex) => (
        <section key={section.id} className="grid gap-3 rounded-card border border-border bg-card p-4">
          <header className="flex flex-wrap items-end gap-3">
            <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
              <Field label={t("courses.staff.sectionEn")}>
                <TextInput value={section.titleEn} disabled={readOnly} onChange={(e) => putSection(sectionIndex, { titleEn: e.target.value })} />
              </Field>
              <Field label={t("courses.staff.sectionBn")}>
                <TextInput value={section.titleBn} disabled={readOnly} onChange={(e) => putSection(sectionIndex, { titleBn: e.target.value })} />
              </Field>
            </div>
            {!readOnly ? (
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" aria-label={t("courses.staff.moveUp")} disabled={sectionIndex === 0} onClick={() => put(move(sections, sectionIndex, -1))}>
                  <ArrowUp aria-hidden="true" className="size-4" />
                </Button>
                <Button variant="ghost" size="sm" aria-label={t("courses.staff.moveDown")} disabled={sectionIndex === sections.length - 1} onClick={() => put(move(sections, sectionIndex, 1))}>
                  <ArrowDown aria-hidden="true" className="size-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => put(sections.filter((_, i) => i !== sectionIndex))} disabled={section.items.length > 0}>
                  {t("courses.staff.removeSection")}
                </Button>
              </div>
            ) : null}
          </header>

          {section.items.length === 0 ? <p className="text-meta text-muted">{t("courses.staff.sectionEmpty")}</p> : null}
          <ol className="grid gap-2">
            {section.items.map((item, itemIndex) => {
              const Icon = item.live ? Radio : KIND_ICON[item.kind];
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-3 rounded-control border border-border bg-bg/40 px-3 py-2.5">
                  <Icon aria-hidden="true" className="size-4.5 shrink-0 text-accent" />
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    <span className="truncate font-semibold">{pickTitle(item, locale)}</span>
                    <span className="flex flex-wrap items-center gap-x-2 text-meta text-muted">
                      <span>{t(`courses.kinds.${item.kind}`)}</span>
                      {item.kind === "CLASS" && item.durationMinutes ? <span>· {formatDuration(item.durationMinutes, locale)}</span> : null}
                      {item.kind === "EXAM" && item.exam?.liveAt ? <span>· {formatDateTime(item.exam.liveAt, locale)}</span> : null}
                      {item.availableFrom ? <span>· {t("courses.staff.opensAt", { when: formatDateTime(item.availableFrom, locale) })}</span> : null}
                    </span>
                  </div>
                  <span className="flex flex-wrap gap-1.5">
                    {item.free ? <Pill tone="accent">{t("courses.staff.badgeFree")}</Pill> : <Pill tone="muted">{t("courses.staff.badgePaid")}</Pill>}
                    {item.kind === "CLASS" && !item.videoId ? <Pill tone="danger">{t("courses.staff.badgeNoLink")}</Pill> : null}
                    {item.kind === "EXAM" && !item.exam ? <Pill tone="danger">{t("courses.staff.badgeNoExam")}</Pill> : null}
                    {item.kind === "MATERIAL" && !item.pdf ? <Pill tone="danger">{t("courses.staff.badgeNoPdf")}</Pill> : null}
                  </span>
                  {!readOnly ? (
                    <span className="flex gap-1">
                      <Button variant="ghost" size="sm" aria-label={t("courses.staff.moveUp")} disabled={itemIndex === 0} onClick={() => putSection(sectionIndex, { items: move(section.items, itemIndex, -1) })}>
                        <ArrowUp aria-hidden="true" className="size-4" />
                      </Button>
                      <Button variant="ghost" size="sm" aria-label={t("courses.staff.moveDown")} disabled={itemIndex === section.items.length - 1} onClick={() => putSection(sectionIndex, { items: move(section.items, itemIndex, 1) })}>
                        <ArrowDown aria-hidden="true" className="size-4" />
                      </Button>
                      <Button variant="ghost" size="sm" aria-label={t("courses.staff.editItem", { title: item.titleEn })} onClick={() => setEditing({ sectionId: section.id, item, isNew: false })}>
                        <Pencil aria-hidden="true" className="size-4" />
                      </Button>
                      <Button variant="ghost" size="sm" aria-label={t("courses.staff.removeItem", { title: item.titleEn })} onClick={() => setRemoving({ sectionId: section.id, item })}>
                        <Trash2 aria-hidden="true" className="size-4 text-danger" />
                      </Button>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>

          {!readOnly ? (
            <div className="flex flex-wrap gap-2">
              {(["CLASS", "EXAM", "MATERIAL"] as LmsItemKind[]).map((kind) => (
                <Button key={kind} variant="secondary" size="sm" onClick={() => setEditing({ sectionId: section.id, item: newItem(kind), isNew: true })}>
                  {t("courses.staff.addKind", { kind: t(`courses.kinds.${kind}`) })}
                </Button>
              ))}
            </div>
          ) : null}
        </section>
      ))}

      {!readOnly ? (
        <div>
          <Button variant="secondary" onClick={() => put([...sections, { id: newLmsId(), titleEn: "", titleBn: "", items: [] }])}>
            {t("courses.staff.addSection")}
          </Button>
        </div>
      ) : null}

      {editing ? (
        <ItemDialog
          initial={editing.item}
          isNew={editing.isNew}
          sections={sections.map((s, i) => ({ id: s.id, title: pickTitle(s, locale).trim() || t("courses.staff.sectionNumber", { number: formatNumber(i + 1, locale) }) }))}
          sectionId={editing.sectionId}
          onClose={() => setEditing(null)}
          onSave={(item, to) => saveItem(editing.sectionId, to, item, editing.isNew)}
        />
      ) : null}

      {removing ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setRemoving(null)}
          title={t("courses.staff.removeItemTitle")}
          body={t("courses.staff.removeItemBody")}
          confirmLabel={t("courses.staff.remove")}
          tone="danger"
          onConfirm={async () => {
            put(sections.map((s) => (s.id === removing.sectionId ? { ...s, items: s.items.filter((i) => i.id !== removing.item.id) } : s)));
            setRemoving(null);
          }}
        />
      ) : null}
    </div>
  );
}
