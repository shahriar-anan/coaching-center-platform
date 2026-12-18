"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { InlineCreate } from "@/components/content/inline-create";
import { useLocale } from "@/i18n/locale-context";
import { useErrorText } from "@/components/lms/shared/lms-common";
import { apiBlob } from "@/lib/api/client";
import { useRole } from "@/lib/auth/guards";
import {
  materialKeys,
  useDeleteMaterial,
  useMaterialAction,
  useMaterialFile,
  useSaveMaterial,
  useStaffMaterial,
  useSaveTopic,
  useStaffMaterialTopics,
  type MaterialInput,
  type StaffMaterial,
} from "@/lib/api/content/materials";
import { useUnsavedWarning } from "@/components/staff/catalog/use-unsaved-warning";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { UploadProgress, useUploadProgress } from "@/components/ui/upload-progress";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { TextInput } from "@/components/ui/text-input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { PdfViewer } from "@/components/pdf/pdf-viewer";
import { useQueryClient } from "@tanstack/react-query";

const LIST = "/staff/materials";

type Form = { topicId: string; titleEn: string; titleBn: string; descriptionEn: string; descriptionBn: string };

function formOf(item: StaffMaterial): Form {
  return {
    topicId: item.topicId ?? "",
    titleEn: item.titleEn,
    titleBn: item.titleBn,
    descriptionEn: item.descriptionEn ?? "",
    descriptionBn: item.descriptionBn ?? "",
  };
}

const EMPTY: Form = { topicId: "", titleEn: "", titleBn: "", descriptionEn: "", descriptionBn: "" };

/** The editor for a new material (no `id`) or an existing one. A new one takes its PDF on save; an existing one takes it at once. */
export function MaterialsStaffEditor({ id }: { id?: string }) {
  const item = useStaffMaterial(id);
  if (id && item.isPending) return <Skeleton variant="card" count={2} />;
  if (id && item.isError) return <ErrorState error={item.error} onRetry={() => void item.refetch()} />;
  return <Editor key={item.data?.id ?? "new"} current={item.data} />;
}

function Editor({ current }: { current?: StaffMaterial }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { toast } = useToast();
  const errorText = useErrorText();
  const role = useRole();
  const queryClient = useQueryClient();
  const isMaster = role.isMasterAdmin;
  const topics = useStaffMaterialTopics();
  const saveTopic = useSaveTopic();
  const save = useSaveMaterial();
  const action = useMaterialAction();
  const remove = useDeleteMaterial();
  const progress = useUploadProgress();
  const file = useMaterialFile(progress.onProgress);
  const initial = current ? formOf(current) : EMPTY;
  const [form, setForm] = useState<Form>(initial);
  const [baseline, setBaseline] = useState<Form>(initial);
  const [saved, setSaved] = useState<StaffMaterial | null>(current ?? null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);
  useUnsavedWarning(dirty || pendingFile !== null);

  const set = (patch: Partial<Form>) => setForm((state) => ({ ...state, ...patch }));
  const hasFile = !!saved?.hasFile;
  const published = saved?.status === "PUBLISHED";
  const hidden = saved?.status === "HIDDEN";
  const busy = save.isPending || action.isPending || file.isPending || remove.isPending;

  function input(): MaterialInput {
    return {
      topicId: form.topicId || null,
      titleEn: form.titleEn.trim(),
      titleBn: form.titleBn.trim(),
      descriptionEn: form.descriptionEn.trim() || null,
      descriptionBn: form.descriptionBn.trim() || null,
    };
  }

  /** Saves the texts (and, for a new material, its PDF). Returns the saved material, or null when it could not be saved. */
  async function onSave(): Promise<StaffMaterial | null> {
    setError(null);
    if (!form.titleEn.trim() || !form.titleBn.trim()) {
      setError(t("courses.errors.titleRequired"));
      return null;
    }
    try {
      let result = await save.mutateAsync({ ...input(), id: saved?.id });
      if (pendingFile && !saved) {
        progress.start();
        result = await file.mutateAsync({ id: result.id, file: pendingFile });
        setPendingFile(null);
      }
      setSaved(result);
      const next = formOf(result);
      setForm(next);
      setBaseline(next);
      toast({ title: t("materials.staff.saved"), tone: "ok" });
      if (!saved) router.replace(`${LIST}/${result.id}`);
      return result;
    } catch (failure) {
      setError(errorText(failure));
      return null;
    }
  }

  /** Publishing needs the PDF: unsaved changes are saved first, so the visitor sees what the page shows. */
  async function publish() {
    setError(null);
    let target = saved;
    if (dirty || !target) {
      target = await onSave();
      if (!target) return;
    }
    try {
      const result = await action.mutateAsync({ id: target.id, action: "publish" });
      setSaved(result);
      toast({ title: t("materials.staff.published"), tone: "ok" });
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  async function hide() {
    if (!saved) return;
    setError(null);
    try {
      const result = await action.mutateAsync({ id: saved.id, action: "hide" });
      setSaved(result);
      toast({ title: t("materials.staff.hidden"), tone: "ok" });
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  async function onFile(picked: File | null) {
    if (!picked) return;
    setError(null);
    if (!saved) {
      setPendingFile(picked);
      return;
    }
    progress.start();
    try {
      const result = await file.mutateAsync({ id: saved.id, file: picked });
      setSaved(result);
      toast({ title: t("materials.staff.saved"), tone: "ok" });
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  async function onDelete() {
    if (!saved) return;
    try {
      await remove.mutateAsync(saved.id);
      queryClient.removeQueries({ queryKey: materialKeys.staffOne(saved.id) });
      toast({ title: t("materials.staff.deleted"), tone: "ok" });
      router.replace(LIST);
    } catch (failure) {
      setError(errorText(failure));
      setConfirmDelete(false);
    }
  }

  const title = saved ? t("materials.staff.editTitle") : t("materials.staff.newTitle");

  return (
    <div className="grid gap-6">
      <PageHeader
        title={title}
        breadcrumbs={[
          { label: t("common.nav.dashboard"), href: "/staff" },
          { label: t("materials.staff.title"), href: LIST },
          { label: title },
        ]}
        actions={
          saved ? (
            <Pill tone={published ? "ok" : hidden ? "warn" : "muted"}>
              {published ? t("materials.staff.statusPublished") : hidden ? t("materials.staff.statusHidden") : t("materials.staff.statusDraft")}
            </Pill>
          ) : null
        }
      />

      {error ? <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-meta text-text">{error}</p> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-5 rounded-card border border-border bg-card p-5 md:p-6">
          <div className="grid gap-2">
            <Field label={t("materials.staff.fieldTopic")} hint={t("materials.staff.optional")}>
              <Select value={form.topicId} onChange={(event) => set({ topicId: event.target.value })}>
                <option value="">{t("materials.staff.noTopic")}</option>
                {(topics.data ?? []).map((topic) => (
                  <option key={topic.id} value={topic.id}>
                    {locale === "bn" ? topic.titleBn : topic.titleEn}
                  </option>
                ))}
              </Select>
            </Field>
            <InlineCreate
              trigger={t("materials.staff.newTopic")}
              nameEnLabel={t("materials.staff.topicEn")}
              nameBnLabel={t("materials.staff.topicBn")}
              bnRequired
              addLabel={t("materials.staff.addTopic")}
              cancelLabel={t("common.actions.cancel")}
              onCreate={async (titleEn, titleBn) => {
                const created = await saveTopic.mutateAsync({ titleEn, titleBn });
                set({ topicId: created.id });
              }}
            />
          </div>
          <Field label={t("materials.staff.fieldTitleEn")} required>
            <TextInput value={form.titleEn} onChange={(event) => set({ titleEn: event.target.value })} maxLength={300} />
          </Field>
          <Field label={t("materials.staff.fieldTitleBn")} required>
            <TextInput value={form.titleBn} onChange={(event) => set({ titleBn: event.target.value })} maxLength={300} />
          </Field>
          <Field label={t("materials.staff.fieldDescEn")} hint={t("materials.staff.optional")}>
            <Textarea value={form.descriptionEn} onChange={(event) => set({ descriptionEn: event.target.value })} rows={3} maxLength={2000} />
          </Field>
          <Field label={t("materials.staff.fieldDescBn")} hint={t("materials.staff.optional")}>
            <Textarea value={form.descriptionBn} onChange={(event) => set({ descriptionBn: event.target.value })} rows={3} maxLength={2000} />
          </Field>

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
            <Button onClick={() => void onSave()} loading={save.isPending} disabled={busy}>
              {t("materials.staff.save")}
            </Button>
            {isMaster && !published ? (
              <Button variant="secondary" onClick={() => void publish()} disabled={busy || (!hasFile && !pendingFile)}>
                {t("materials.staff.publish")}
              </Button>
            ) : null}
            {isMaster && published ? (
              <Button variant="secondary" onClick={() => void hide()} disabled={busy}>
                {t("materials.staff.hide")}
              </Button>
            ) : null}
            {isMaster && saved ? (
              <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
                {t("materials.staff.delete")}
              </Button>
            ) : null}
          </div>
          {!isMaster ? <p className="text-meta text-muted">{t("materials.staff.masterOnly")}</p> : null}
        </div>

        <aside className="grid content-start gap-4 rounded-card border border-border bg-card p-5">
          <p className="text-label font-bold text-text">{t("materials.staff.fieldPdf")}</p>
          <div className="flex items-center gap-3 rounded-xl border border-border p-3">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent">
              <FileText className="size-5" />
            </span>
            <div className="min-w-0 text-meta">
              {hasFile && saved ? (
                <p className="truncate font-semibold">{saved.fileName ?? t("materials.pdf")}</p>
              ) : pendingFile ? (
                <p className="truncate font-semibold">{pendingFile.name}</p>
              ) : (
                <p className="text-muted">{t("materials.staff.noFile")}</p>
              )}
            </div>
          </div>
          <p className="text-meta text-muted">{t("materials.staff.pdfHelp")}</p>
          <UploadProgress percent={file.isPending ? progress.percent : null} />
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-border px-4 text-label font-semibold hover:border-accent">
              <input
                type="file"
                accept="application/pdf"
                className="sr-only"
                disabled={busy}
                onChange={(event) => {
                  const picked = event.target.files?.[0] ?? null;
                  event.target.value = "";
                  void onFile(picked);
                }}
              />
              {hasFile || pendingFile ? t("materials.staff.replaceFile") : t("materials.staff.chooseFile")}
            </label>
            {hasFile && saved ? (
              <Button variant="ghost" onClick={() => setViewing(true)}>
                {t("materials.staff.openPdf")}
              </Button>
            ) : null}
          </div>
        </aside>
      </div>

      {viewing && saved ? (
        <Dialog open={viewing} onOpenChange={setViewing} title={saved.titleEn} className="max-w-4xl">
          <PdfViewer
            load={(options) => apiBlob(`/api/v1/staff/materials/${saved.id}/file`, options)}
            cacheKey={`/api/v1/staff/materials/${saved.id}/file`}
            fileKind="other"
            label={t("materials.viewerLabel", { title: locale === "bn" ? saved.titleBn : saved.titleEn })}
          />
        </Dialog>
      ) : null}

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("materials.staff.delete")}
        body={t("materials.staff.deleteConfirm")}
        confirmLabel={t("materials.staff.delete")}
        tone="danger"
        onConfirm={onDelete}
      />
    </div>
  );
}
