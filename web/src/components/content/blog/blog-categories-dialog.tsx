"use client";

import { useState, type FormEvent } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { ApiError } from "@/lib/api/errors";
import { useErrorText } from "@/components/lms/shared/lms-common";
import {
  categoryName,
  useDeleteBlogCategory,
  useSaveBlogCategory,
  useStaffBlogCategories,
  type BlogCategory,
} from "@/lib/api/content/blog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";

/**
 * The blog's categories for the Master Admin: the list with each one's post count, a form to add one, and rename and delete on
 * every row. Deleting asks first, and keeps the category's posts. Others who can edit posts see the list only.
 */
export function BlogCategoriesDialog({ open, onOpenChange, canEdit }: { open: boolean; onOpenChange: (open: boolean) => void; canEdit: boolean }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useErrorText();
  const list = useStaffBlogCategories();
  const save = useSaveBlogCategory();
  const remove = useDeleteBlogCategory();
  const [editing, setEditing] = useState<string | null>(null);
  const [nameEn, setNameEn] = useState("");
  const [nameBn, setNameBn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<BlogCategory | null>(null);

  function begin(category: BlogCategory | null) {
    setEditing(category?.id ?? "new");
    setNameEn(category?.nameEn ?? "");
    setNameBn(category?.nameBn ?? "");
    setError(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await save.mutateAsync({ id: editing && editing !== "new" ? editing : undefined, nameEn: nameEn.trim(), nameBn: nameBn.trim() || null });
      toast({ title: t("blog.staff.catSaved"), tone: "ok" });
      setEditing(null);
    } catch (failure) {
      setError(failure instanceof ApiError && failure.fieldErrors?.some((item) => item.message.includes("already exists")) ? t("blog.staff.catNameTaken") : errorText(failure));
    }
  }

  const form = (
    <form onSubmit={submit} className="grid gap-3 rounded-card border border-border bg-bg p-4">
      <Field label={t("blog.staff.catNameEn")} required>
        <TextInput value={nameEn} onChange={(event) => setNameEn(event.target.value)} maxLength={80} autoFocus />
      </Field>
      <Field label={t("blog.staff.catNameBn")}>
        <TextInput value={nameBn} onChange={(event) => setNameBn(event.target.value)} maxLength={80} />
      </Field>
      {error ? <p role="alert" className="text-meta text-danger">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={save.isPending} disabled={!nameEn.trim()}>
          {t("blog.staff.catSave")}
        </Button>
        <Button variant="ghost" onClick={() => setEditing(null)}>
          {t("blog.staff.catCancel")}
        </Button>
      </div>
    </form>
  );

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange} title={t("blog.staff.categoriesTitle")} description={t("blog.staff.categoriesLead")}>
        <div className="grid gap-4">
          {list.isPending ? (
            <Skeleton variant="rows" count={3} />
          ) : (list.data ?? []).length === 0 ? (
            <p className="text-body text-muted">{t("blog.staff.catEmpty")}</p>
          ) : (
            <ul className="grid divide-y divide-border rounded-card border border-border">
              {(list.data ?? []).map((category) => (
                <li key={category.id} className="grid gap-3 p-3">
                  {editing === category.id ? (
                    form
                  ) : (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{categoryName(category, locale)}</span>
                        <span className="text-meta text-muted">{t("blog.staff.catPosts", { n: formatNumber(category.postCount, locale) })}</span>
                      </span>
                      {canEdit ? (
                        <span className="flex items-center gap-1">
                          <Button variant="ghost" size="sm" onClick={() => begin(category)}>
                            {t("blog.staff.catRename")}
                          </Button>
                          <Button variant="danger" size="sm" onClick={() => setDeleting(category)}>
                            {t("blog.staff.catDelete")}
                          </Button>
                        </span>
                      ) : null}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canEdit ? (editing === "new" ? form : <div><Button variant="secondary" onClick={() => begin(null)}>{t("blog.staff.catAdd")}</Button></div>) : null}
        </div>
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => !next && setDeleting(null)}
        title={t("blog.staff.catDelete")}
        body={t("blog.staff.catDeleteConfirm")}
        confirmLabel={t("blog.staff.catDelete")}
        tone="danger"
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          toast({ title: t("blog.staff.catDeleted"), tone: "ok" });
        }}
      />
    </>
  );
}
