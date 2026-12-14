"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { useErrorText } from "@/components/lms/shared/lms-common";
import { useDeleteTopic, useSaveTopic, useStaffMaterialTopics, type MaterialTopic } from "@/lib/api/content/materials";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

type Draft = { id?: string; titleEn: string; titleBn: string };
const BLANK: Draft = { titleEn: "", titleBn: "" };

/** Adds, renames and deletes the topics the materials page is grouped by. */
export function TopicsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useErrorText();
  const topics = useStaffMaterialTopics();
  const save = useSaveTopic();
  const remove = useDeleteTopic();
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<MaterialTopic | null>(null);

  async function onSave() {
    setError(null);
    if (!draft.titleEn.trim() || !draft.titleBn.trim()) {
      setError(t("courses.errors.titleRequired"));
      return;
    }
    try {
      await save.mutateAsync({ id: draft.id, titleEn: draft.titleEn.trim(), titleBn: draft.titleBn.trim() });
      toast({ title: t("materials.staff.topicSaved"), tone: "ok" });
      setDraft(BLANK);
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  async function onDelete() {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      toast({ title: t("materials.staff.topicDeleted"), tone: "ok" });
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setDeleting(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t("materials.staff.topicsTitle")} description={t("materials.staff.topicsLead")}>
      <div className="grid gap-5">
        {error ? <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-meta">{error}</p> : null}
        <ul className="grid gap-2">
          {(topics.data ?? []).map((topic) => (
            <li key={topic.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{locale === "bn" ? topic.titleBn : topic.titleEn}</p>
                <p className="text-meta text-muted">
                  {locale === "bn" ? topic.titleEn : topic.titleBn} · {topic.materialCount}
                </p>
              </div>
              <div className="flex shrink-0">
                <IconButton label={t("materials.staff.editTopic")} icon={<Pencil className="size-4" />} onClick={() => setDraft({ id: topic.id, titleEn: topic.titleEn, titleBn: topic.titleBn })} />
                <IconButton
                  label={t("materials.staff.deleteTopic")}
                  icon={<Trash2 className="size-4" />}
                  onClick={() => setDeleting(topic)}
                />
              </div>
            </li>
          ))}
        </ul>
        <div className="grid gap-3 rounded-xl border border-border p-4">
          <Field label={t("materials.staff.topicEn")} required>
            <TextInput value={draft.titleEn} onChange={(event) => setDraft({ ...draft, titleEn: event.target.value })} maxLength={200} />
          </Field>
          <Field label={t("materials.staff.topicBn")} required>
            <TextInput value={draft.titleBn} onChange={(event) => setDraft({ ...draft, titleBn: event.target.value })} maxLength={200} />
          </Field>
          <div className="flex gap-2">
            <Button onClick={() => void onSave()} loading={save.isPending}>
              {draft.id ? t("materials.staff.saveTopic") : t("materials.staff.addTopic")}
            </Button>
            {draft.id ? (
              <Button variant="ghost" onClick={() => setDraft(BLANK)}>
                {t("materials.staff.addTopic")}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(value) => !value && setDeleting(null)}
        title={t("materials.staff.deleteTopic")}
        body={t("materials.staff.topicDeleteConfirm")}
        confirmLabel={t("materials.staff.deleteTopic")}
        tone="danger"
        onConfirm={onDelete}
      />
    </Dialog>
  );
}
