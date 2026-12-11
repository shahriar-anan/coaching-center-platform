"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { checkYoutube, useExamOptions } from "@/lib/api/lms/staff";
import { LmsFileDrop } from "@/components/lms/shared/lms-file-drop";
import type { LmsUploaded } from "@/lib/api/lms/request";
import { newLmsId } from "@/lib/api/lms/ids";
import type { LmsExamRef, LmsItemDraft, LmsItemKind, LmsYoutubeCheck } from "@/lib/api/lms/types";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DateTimeInput } from "@/components/ui/date-time-input";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TextInput } from "@/components/ui/text-input";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";

/** A new item of a kind, with its empty fields. The id is made once, when the item is first added. */
export function newItem(kind: LmsItemKind): LmsItemDraft {
  return {
    id: newLmsId(),
    kind,
    titleEn: "",
    titleBn: "",
    free: false,
    availableFrom: null,
    videoSource: kind === "CLASS" ? "YOUTUBE" : null,
    videoId: null,
    thumbnailUrl: null,
    durationMinutes: null,
    live: false,
    notesEn: "",
    notesBn: "",
    exam: null,
    pdf: null,
    attachments: [],
  };
}

const MAX_PDF = 25 * 1024 * 1024;

/**
 * The dialog that adds or edits one item (plan section 11). A class needs a YouTube link that passes the check on save; an exam
 * is picked from the existing exams and keeps its own rules; a material is a PDF.
 */
export function ItemDialog({
  initial,
  isNew,
  sections = [],
  sectionId = "",
  onSave,
  onClose,
}: {
  initial: LmsItemDraft;
  isNew: boolean;
  /** The course's sections, so an item can be moved to another one; the choice shows when there are two or more. */
  sections?: { id: string; title: string }[];
  sectionId?: string;
  onSave: (item: LmsItemDraft, sectionId: string) => void;
  onClose: () => void;
}) {
  const [section, setSection] = useState(sectionId);
  const { t, locale } = useLocale();
  const [item, setItem] = useState<LmsItemDraft>(initial);
  const [link, setLink] = useState(initial.videoId ? `https://youtu.be/${initial.videoId}` : "");
  const [check, setCheck] = useState<LmsYoutubeCheck | null>(initial.videoId ? { ok: true, videoId: initial.videoId, title: null, thumbnailUrl: initial.thumbnailUrl, reason: null } : null);
  const [checking, setChecking] = useState(false);
  const [examQuery, setExamQuery] = useState("");
  // The picker asks the server only after a pause in typing (300 ms), so one request covers a word, not each letter.
  const [examSearch, setExamSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setExamSearch(examQuery.trim()), 300);
    return () => clearTimeout(timer);
  }, [examQuery]);
  const exams = useExamOptions(examSearch);
  const set = (patch: Partial<LmsItemDraft>) => setItem((current) => ({ ...current, ...patch }));

  const linkChanged = item.kind === "CLASS" && link.trim() !== (initial.videoId ? `https://youtu.be/${initial.videoId}` : "");
  // A class saves only with a link that checked out; an edit that keeps the same link needs no new check.
  // The API leaves a null field out of the item, so a missing videoId, exam or pdf counts as none (`== null`).
  const classReady = item.kind !== "CLASS" || (check?.ok === true && item.videoId != null);
  const titlesReady = item.titleEn.trim() !== "" && item.titleBn.trim() !== "";
  const examReady = item.kind !== "EXAM" || item.exam != null;
  const pdfReady = item.kind !== "MATERIAL" || item.pdf != null;
  const ready = titlesReady && classReady && examReady && pdfReady;

  async function runCheck() {
    setChecking(true);
    try {
      const result = await checkYoutube(link.trim());
      setCheck(result);
      if (result.ok && result.videoId) set({ videoId: result.videoId, thumbnailUrl: result.thumbnailUrl });
      if (result.ok && !item.titleEn && result.title) set({ titleEn: result.title });
    } finally {
      setChecking(false);
    }
  }

  /** A PDF the server has stored (the picker sends it at once). A new material starts with no download; an attachment may be downloaded. */
  function storePdf(uploaded: LmsUploaded, target: "material" | "attachment") {
    if (target === "material") {
      set({ pdf: { name: uploaded.name, byteSize: uploaded.byteSize, downloadable: false, storedName: uploaded.storedName } });
    } else {
      set({ attachments: [...item.attachments, { name: uploaded.name, byteSize: uploaded.byteSize, downloadable: true, storedName: uploaded.storedName }] });
    }
  }

  const kindTitle = t(`courses.kinds.${item.kind}`);

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={isNew ? t("courses.staff.itemNew", { kind: kindTitle }) : t("courses.staff.itemEdit", { kind: kindTitle })}
      className="sm:max-w-2xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("courses.staff.cancel")}</Button>
          <Button disabled={!ready} onClick={() => onSave(item, section)}>{t("courses.staff.itemSave")}</Button>
        </>
      }
    >
      <div className="grid gap-4">
        {sections.length > 1 ? (
          <Field label={t("courses.staff.itemSection")}>
            <Select value={section} onChange={(e) => setSection(e.target.value)}>
              {sections.map((option) => (
                <option key={option.id} value={option.id}>{option.title}</option>
              ))}
            </Select>
          </Field>
        ) : null}
        {item.kind === "CLASS" ? (
          <section className="grid gap-3 rounded-card border border-border p-3">
            <Field label={t("courses.staff.youtubeLink")} hint={t("courses.staff.youtubeHint")} error={check && !check.ok ? t(`courses.staff.youtubeReason.${check.reason ?? "NOT_FOUND"}`) : undefined}>
                <TextInput
                  inputMode="url"
                  value={link}
                  placeholder="https://youtu.be/…"
                  onChange={(e) => {
                    setLink(e.target.value);
                    setCheck(null);
                    set({ videoId: null, thumbnailUrl: initial.kind === "CLASS" && initial.videoId && e.target.value === `https://youtu.be/${initial.videoId}` ? initial.thumbnailUrl : null });
                  }}
                />
            </Field>
            <Button variant="secondary" className="justify-self-start" loading={checking} disabled={!link.trim() || (!linkChanged && check?.ok === true)} onClick={() => void runCheck()}>
              {t("courses.staff.checkLink")}
            </Button>
            {check?.ok ? (
              <div className="flex gap-3 rounded-control bg-bg p-2">
                {item.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.thumbnailUrl} alt="" className="h-16 w-28 rounded-control object-cover" />
                ) : null}
                <p className="text-meta text-muted">
                  <span className="block font-semibold text-text">{t("courses.staff.linkOk")}</span>
                  {t("courses.staff.linkId", { id: item.videoId ?? "" })}
                </p>
              </div>
            ) : null}
            <Field label={t("courses.staff.duration")} hint={t("courses.staff.durationHint")}>
              <NumberInput min={1} step={1} value={item.durationMinutes ?? ""} onChange={(e) => set({ durationMinutes: Number(e.target.value) || null })} />
            </Field>
            <Switch showLabel id="item-live" label={t("courses.staff.isLive")} checked={item.live} onCheckedChange={(value) => set({ live: value })} />
          </section>
        ) : null}

        {item.kind === "EXAM" ? (
          <section className="grid gap-3 rounded-card border border-border p-3">
            <Field label={t("courses.staff.findExam")}>
              <TextInput type="search" value={examQuery} placeholder={t("courses.staff.findExamHint")} onChange={(e) => setExamQuery(e.target.value)} />
            </Field>
            <ul role="listbox" aria-label={t("courses.staff.findExam")} className="grid max-h-60 gap-1 overflow-y-auto">
              {(exams.data ?? []).map((exam) => (
                <li key={exam.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={item.exam?.id === exam.id}
                    onClick={() => set({ exam: exam as LmsExamRef, titleEn: exam.titleEn, titleBn: exam.titleBn })}
                    className={cn(
                      "flex w-full min-h-11 items-center justify-between gap-3 rounded-control border px-3 py-2 text-start text-body fx-transition",
                      item.exam?.id === exam.id ? "border-accent bg-accent/10" : "border-border hover:bg-bg",
                      // The selected row keeps a bar as its second cue; the others show the bar on hover.
                      item.exam?.id === exam.id ? fx.rowBarOn : cn(fx.tint, fx.rowBar),
                    )}
                  >
                    <span className="min-w-0 truncate">{exam.titleEn}</span>
                    <span className="shrink-0 text-meta text-muted">
                      {exam.scope === "PACKAGE" ? t("courses.staff.packageWord", { count: formatNumber(exam.examCount ?? 0, locale) }) : exam.type ?? ""}
                    </span>
                  </button>
                </li>
              ))}
              {exams.isSuccess && (exams.data ?? []).length === 0 ? <li className="text-meta text-muted">{t("courses.staff.noExams")}</li> : null}
            </ul>
          </section>
        ) : null}

        {item.kind === "MATERIAL" ? (
          <section className="grid gap-3 rounded-card border border-border p-3">
            <LmsFileDrop
              kind="PDF"
              accept="pdf"
              maxBytes={MAX_PDF}
              file={item.pdf ? { name: item.pdf.name, size: item.pdf.byteSize } : undefined}
              onUploaded={(uploaded) => storePdf(uploaded, "material")}
              id="material-file"
            />
            <Switch showLabel id="material-download" label={t("courses.staff.downloadable")} checked={Boolean(item.pdf?.downloadable)} disabled={!item.pdf} onCheckedChange={(value) => item.pdf && set({ pdf: { ...item.pdf, downloadable: value } })} />
          </section>
        ) : null}

        {item.kind === "CLASS" ? (
          <section className="grid gap-3 rounded-card border border-border p-3">
            <p className="text-meta font-medium text-muted">{t("courses.staff.attachments")}</p>
            <ul className="grid gap-1.5">
              {item.attachments.map((a, index) => (
                <li key={index} className="flex items-center justify-between gap-2 text-body">
                  <span className="truncate">{a.name}</span>
                  <Button variant="ghost" size="sm" onClick={() => set({ attachments: item.attachments.filter((_, i) => i !== index) })}>
                    {t("courses.staff.remove")}
                  </Button>
                </li>
              ))}
            </ul>
            <LmsFileDrop kind="PDF" accept="pdf" maxBytes={MAX_PDF} onUploaded={(uploaded) => storePdf(uploaded, "attachment")} id="attachment-file" />
          </section>
        ) : null}

        <section className="grid gap-3 sm:grid-cols-2">
          <Field label={t("courses.staff.titleEn")} required>
            <TextInput value={item.titleEn} onChange={(e) => set({ titleEn: e.target.value })} />
          </Field>
          <Field label={t("courses.staff.titleBn")} required>
            <TextInput value={item.titleBn} onChange={(e) => set({ titleBn: e.target.value })} />
          </Field>
          <Field label={t("courses.staff.availableFrom")} hint={t("courses.staff.availableHint")}>
            <DateTimeInput value={item.availableFrom} onChange={(iso) => set({ availableFrom: iso })} clearable />
          </Field>
          <div className="grid content-end gap-2">
            <Switch showLabel id="item-free" label={t("courses.staff.freeItem")} checked={item.free} onCheckedChange={(value) => set({ free: value })} />
            <p className="text-meta text-muted">{t(item.kind === "EXAM" ? "courses.staff.freeExamHint" : "courses.staff.freeItemHint")}</p>
          </div>
        </section>

        {item.kind !== "EXAM" ? (
          <section className="grid gap-3 sm:grid-cols-2">
            <Field label={t("courses.staff.notesEn")}>
              <Textarea rows={3} value={item.notesEn} onChange={(e) => set({ notesEn: e.target.value })} />
            </Field>
            <Field label={t("courses.staff.notesBn")}>
              <Textarea rows={3} value={item.notesBn} onChange={(e) => set({ notesBn: e.target.value })} />
            </Field>
          </section>
        ) : null}
      </div>
    </Dialog>
  );
}
