"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { pickTitle, formatNumber } from "@/lib/format";
import { useDeleteCategory, useOrderCategories, useSaveCategory, useSaveInstructor, useStaffCategories, useStaffInstructors, useInstructorAccounts } from "@/lib/api/lms/staff";
import type { LmsInstructor } from "@/lib/api/lms/types";
import { assetSrc, useErrorText, useLmsRole } from "@/components/lms/shared/lms-common";
import { LmsFileDrop } from "@/components/lms/shared/lms-file-drop";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";

const MAX_IMAGE = 5 * 1024 * 1024;

function crumbs(t: (key: string) => string, title: string) {
  return [{ label: t("courses.staff.home"), href: "/staff" }, { label: t("courses.staff.listTitle"), href: "/staff/courses" }, { label: title }];
}

/** `/staff/courses/categories`: the course categories, in order. Deleting one is refused while a course uses it. */
export function CategoriesPage() {
  const { t, locale } = useLocale();
  const role = useLmsRole();
  const list = useStaffCategories();
  const order = useOrderCategories();
  const remove = useDeleteCategory();
  const errorText = useErrorText();
  const { toast } = useToast();
  const [editing, setEditing] = useState<null | { id?: string; titleEn: string; titleBn: string }>(null);
  const canEdit = role === "MASTER_ADMIN" || role === "SYSTEM_ADMIN";
  const rows = list.data ?? [];
  const move = (index: number, delta: number) => {
    const next = [...rows];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    order.mutate(next.map((c) => c.id));
  };

  return (
    <>
      <PageHeader
        title={t("courses.staff.categoriesTitle")}
        breadcrumbs={crumbs(t, t("courses.staff.categoriesTitle"))}
        actions={canEdit ? <Button onClick={() => setEditing({ titleEn: "", titleBn: "" })}>{t("courses.staff.newCategory")}</Button> : null}
      />
      {list.isPending ? (
        <Skeleton variant="rows" count={3} />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={t("courses.staff.noCategories")} body={t("courses.staff.noCategoriesBody")} />
      ) : (
        <Table
          rowKey={(row) => row.id}
          rows={rows}
          columns={[
            { key: "order", header: "#", cell: (row) => formatNumber(row.position + 1, locale), mobileHidden: true },
            { key: "title", header: t("courses.staff.colTitle"), cell: (row) => pickTitle(row, locale) },
            { key: "courses", header: t("courses.staff.colCourses"), align: "end", cell: (row) => formatNumber(row.courseCount, locale) },
            {
              key: "actions",
              header: "",
              cell: (row) =>
                canEdit ? (
                  <span className="flex flex-wrap justify-end gap-1">
                    <Button variant="ghost" size="sm" aria-label={t("courses.staff.moveUp")} disabled={row.position === 0} onClick={() => move(row.position, -1)}>↑</Button>
                    <Button variant="ghost" size="sm" aria-label={t("courses.staff.moveDown")} disabled={row.position === rows.length - 1} onClick={() => move(row.position, 1)}>↓</Button>
                    <Button variant="ghost" size="sm" onClick={() => setEditing({ id: row.id, titleEn: row.titleEn, titleBn: row.titleBn })}>{t("courses.staff.edit")}</Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={row.courseCount > 0}
                      onClick={() => remove.mutate(row.id, { onError: (error) => toast({ title: errorText(error), tone: "danger" }) })}
                    >
                      {t("courses.staff.remove")}
                    </Button>
                  </span>
                ) : null,
            },
          ]}
        />
      )}
      {editing ? <CategoryDialog initial={editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function CategoryDialog({ initial, onClose }: { initial: { id?: string; titleEn: string; titleBn: string }; onClose: () => void }) {
  const { t } = useLocale();
  const save = useSaveCategory();
  const errorText = useErrorText();
  const { toast } = useToast();
  const [value, setValue] = useState(initial);
  const valid = value.titleEn.trim() && value.titleBn.trim();
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={initial.id ? t("courses.staff.editCategory") : t("courses.staff.newCategory")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("courses.staff.cancel")}</Button>
          <Button
            disabled={!valid}
            loading={save.isPending}
            onClick={() =>
              save.mutate(value, {
                onSuccess: () => onClose(),
                onError: (error) => toast({ title: errorText(error), tone: "danger" }),
              })
            }
          >
            {t("courses.staff.save")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label={t("courses.staff.titleEn")} required><TextInput value={value.titleEn} onChange={(e) => setValue({ ...value, titleEn: e.target.value })} /></Field>
        <Field label={t("courses.staff.titleBn")} required><TextInput value={value.titleBn} onChange={(e) => setValue({ ...value, titleBn: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}

/** `/staff/courses/instructors`: the display profiles shown on course pages. A profile can be linked to a staff Instructor account, who then answers that course's Q&A. */
export function InstructorsPage() {
  const { t, locale } = useLocale();
  const role = useLmsRole();
  const list = useStaffInstructors();
  const [editing, setEditing] = useState<LmsInstructor | "new" | null>(null);
  const canEdit = role === "MASTER_ADMIN" || role === "SYSTEM_ADMIN";
  return (
    <>
      <PageHeader
        title={t("courses.staff.instructorsTitle")}
        breadcrumbs={crumbs(t, t("courses.staff.instructorsTitle"))}
        actions={canEdit ? <Button onClick={() => setEditing("new")}>{t("courses.staff.newInstructor")}</Button> : null}
      />
      {list.isPending ? (
        <Skeleton variant="rows" count={3} />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState title={t("courses.staff.noInstructors")} body={t("courses.staff.noInstructorsBody")} />
      ) : (
        <Table
          rowKey={(row) => row.id}
          rows={list.data ?? []}
          columns={[
            { key: "name", header: t("courses.staff.colName"), cell: (row) => (locale === "bn" ? row.nameBn : row.nameEn) },
            { key: "account", header: t("courses.staff.colAccount"), cell: (row) => row.userName ?? t("courses.staff.noAccount"), mobileHidden: true },
            {
              key: "actions",
              header: "",
              cell: (row) => (canEdit ? <Button variant="ghost" size="sm" onClick={() => setEditing(row)}>{t("courses.staff.edit")}</Button> : null),
            },
          ]}
        />
      )}
      {editing ? <InstructorDialog initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function InstructorDialog({ initial, onClose }: { initial: LmsInstructor | null; onClose: () => void }) {
  const { t } = useLocale();
  const save = useSaveInstructor();
  const accounts = useInstructorAccounts();
  const errorText = useErrorText();
  const { toast } = useToast();
  const [value, setValue] = useState({
    nameEn: initial?.nameEn ?? "",
    nameBn: initial?.nameBn ?? "",
    bioEn: initial?.bioEn ?? "",
    bioBn: initial?.bioBn ?? "",
    photoUrl: initial?.photoUrl ?? null,
    userId: initial?.userId ?? null,
  });
  const valid = value.nameEn.trim() && value.nameBn.trim();
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={initial ? t("courses.staff.editInstructor") : t("courses.staff.newInstructor")}
      description={t("courses.staff.instructorHint")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("courses.staff.cancel")}</Button>
          <Button
            disabled={!valid}
            loading={save.isPending}
            onClick={() =>
              save.mutate({ ...value, id: initial?.id }, {
                onSuccess: () => onClose(),
                onError: (error) => toast({ title: errorText(error), tone: "danger" }),
              })
            }
          >
            {t("courses.staff.save")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("courses.staff.nameEn")} required><TextInput value={value.nameEn} onChange={(e) => setValue({ ...value, nameEn: e.target.value })} /></Field>
        <Field label={t("courses.staff.nameBn")} required><TextInput value={value.nameBn} onChange={(e) => setValue({ ...value, nameBn: e.target.value })} /></Field>
        <div className="grid content-start gap-3 sm:col-span-2">
          <Field label={t("courses.staff.photo")} hint={t("courses.staff.photoHint")}>
            <LmsFileDrop
              kind="IMAGE"
              accept="image"
              maxBytes={MAX_IMAGE}
              id="instructor-photo"
              onUploaded={(uploaded) => setValue((current) => ({ ...current, photoUrl: uploaded.url }))}
            />
          </Field>
          {value.photoUrl ? (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={assetSrc(value.photoUrl)} alt="" className="size-14 shrink-0 rounded-full object-cover" />
              <Button variant="ghost" size="sm" onClick={() => setValue({ ...value, photoUrl: null })}>{t("courses.staff.removeCover")}</Button>
            </div>
          ) : null}
        </div>
        <Field label={t("courses.staff.bioEn")}><Textarea rows={3} value={value.bioEn} onChange={(e) => setValue({ ...value, bioEn: e.target.value })} /></Field>
        <Field label={t("courses.staff.bioBn")}><Textarea rows={3} value={value.bioBn} onChange={(e) => setValue({ ...value, bioBn: e.target.value })} /></Field>
        <Field label={t("courses.staff.linkAccount")} hint={t("courses.staff.linkAccountHint")}>
          <Select value={value.userId ?? ""} onChange={(e) => setValue({ ...value, userId: e.target.value || null })}>
            <option value="">{t("courses.staff.noAccount")}</option>
            {(accounts.data ?? []).map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </Select>
        </Field>
      </div>
    </Dialog>
  );
}
