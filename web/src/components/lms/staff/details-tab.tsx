"use client";

import { useLocale } from "@/i18n/locale-context";
import { useStaffCategories } from "@/lib/api/lms/staff";
import type { LmsCourseDraft } from "@/lib/api/lms/types";
import { pickTitle } from "@/lib/format";
import { CourseCover } from "@/components/lms/shared/lms-common";
import { LmsFileDrop } from "@/components/lms/shared/lms-file-drop";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TextInput } from "@/components/ui/text-input";
import type { DraftProps } from "./course-editor";
import { CourseCategoryPicker } from "@/components/lms/staff/course-category-picker";

const MAX_IMAGE = 5 * 1024 * 1024;

/**
 * The Details tab: what the course is called, what it says, its category, the planned numbers of classes and exams (F2) and its
 * WhatsApp group. `errors` holds the API's field errors from the last save, by field name.
 */
export function DetailsTab({ draft, setDraft, readOnly, errors = {} }: DraftProps & { errors?: Record<string, string> }) {
  const { t, locale } = useLocale();
  const categories = useStaffCategories();
  const set = <K extends keyof LmsCourseDraft>(key: K, value: LmsCourseDraft[K]) => setDraft({ ...draft, [key]: value });

  return (
    <div className="grid gap-5">
      <section className="grid gap-4 rounded-card border border-border bg-card p-4 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <h2 className="text-card-title font-bold">{t("courses.staff.cover")}</h2>
          <p className="text-meta text-muted">{t("courses.staff.coverHint")}</p>
          {readOnly ? null : (
            <LmsFileDrop
              kind="IMAGE"
              accept="image"
              maxBytes={MAX_IMAGE}
              id="cover-file"
              onUploaded={(uploaded) => setDraft((current) => ({ ...current, coverUrl: uploaded.url }))}
            />
          )}
          {draft.coverUrl && !readOnly ? (
            <div>
              <Button variant="ghost" size="sm" onClick={() => set("coverUrl", null)}>{t("courses.staff.removeCover")}</Button>
            </div>
          ) : null}
        </div>
        <CourseCover src={draft.coverUrl} title={pickTitle(draft, locale) || t("courses.staff.untitled")} />
      </section>

      <section className="grid gap-4 rounded-card border border-border bg-card p-4 sm:grid-cols-2">
        <Field label={t("courses.staff.titleEn")} required>
          <TextInput value={draft.titleEn} disabled={readOnly} onChange={(e) => set("titleEn", e.target.value)} />
        </Field>
        <Field label={t("courses.staff.titleBn")} required>
          <TextInput value={draft.titleBn} disabled={readOnly} onChange={(e) => set("titleBn", e.target.value)} />
        </Field>
        <Field label={t("courses.staff.summaryEn")} hint={t("courses.staff.summaryHint")}>
          <Textarea rows={2} maxLength={300} value={draft.summaryEn} disabled={readOnly} onChange={(e) => set("summaryEn", e.target.value)} />
        </Field>
        <Field label={t("courses.staff.summaryBn")} hint={t("courses.staff.summaryHint")}>
          <Textarea rows={2} maxLength={300} value={draft.summaryBn} disabled={readOnly} onChange={(e) => set("summaryBn", e.target.value)} />
        </Field>
        <Field label={t("courses.staff.category")}>
          <CourseCategoryPicker
            categories={categories.data ?? []}
            value={draft.categoryId ?? null}
            disabled={readOnly}
            onChange={(id) => set("categoryId", id)}
          />
        </Field>
        <Field label={t("courses.staff.plannedClasses")} hint={t("courses.staff.plannedHint")} error={errors.plannedClasses} required>
          <NumberInput
            min={0}
            max={999}
            step={1}
            value={draft.plannedClasses ?? ""}
            disabled={readOnly}
            onChange={(e) => set("plannedClasses", e.target.value.trim() === "" ? null : Number(e.target.value))}
          />
        </Field>
        <Field label={t("courses.staff.plannedExams")} hint={t("courses.staff.plannedHint")} error={errors.plannedExams} required>
          <NumberInput
            min={0}
            max={999}
            step={1}
            value={draft.plannedExams ?? ""}
            disabled={readOnly}
            onChange={(e) => set("plannedExams", e.target.value.trim() === "" ? null : Number(e.target.value))}
          />
        </Field>
        <Field label={t("courses.staff.whatsapp")} hint={t("courses.staff.whatsappHint")}>
          <TextInput
            inputMode="url"
            placeholder="https://chat.whatsapp.com/…"
            value={draft.whatsappUrl ?? ""}
            disabled={readOnly}
            onChange={(e) => set("whatsappUrl", e.target.value.trim() || null)}
          />
        </Field>
        <div className="grid gap-2 sm:col-span-2">
          <Switch
            showLabel
            id="course-popular"
            label={t("courses.staff.popular")}
            checked={draft.popular}
            disabled={readOnly}
            onCheckedChange={(value) => set("popular", value)}
          />
          <p className="text-meta text-muted">{t("courses.staff.popularHint")}</p>
        </div>
      </section>

      <section className="grid gap-4 rounded-card border border-border bg-card p-4">
        <RichTextEditor label={t("courses.staff.descriptionEn")} value={draft.descriptionEn} disabled={readOnly} onChange={(html) => set("descriptionEn", html)} />
        <RichTextEditor label={t("courses.staff.descriptionBn")} value={draft.descriptionBn} disabled={readOnly} onChange={(html) => set("descriptionBn", html)} />
      </section>

    </div>
  );
}
