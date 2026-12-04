"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { pickTitle, formatNumber } from "@/lib/format";
import { useDeleteCategory, useOrderCategories, useSaveCategory, useSaveInstructor, useStaffCategories, useStaffInstructors, useInstructorAccounts } from "@/lib/api/lms/staff";
import { childrenOf, subtreeIds, treeRows } from "@/lib/api/lms/category-tree";
import type { LmsCategory, LmsInstructor } from "@/lib/api/lms/types";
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

/** The editor's state: the fields, and the parent (null is the top level). `id` is there when renaming or moving. */
type EditingCategory = { id?: string; titleEn: string; titleBn: string; parentId: string | null };

/**
 * `/staff/courses/categories`: the course categories as a tree, in order (V113). A subcategory sits under its parent. Deleting one is
 * refused while a course uses it or while it has a subcategory.
 */
export function CategoriesPage() {
  const { t, locale } = useLocale();
  const role = useLmsRole();
  const list = useStaffCategories();
  const order = useOrderCategories();
  const remove = useDeleteCategory();
  const errorText = useErrorText();
  const { toast } = useToast();
  const [editing, setEditing] = useState<null | EditingCategory>(null);
  const canEdit = role === "MASTER_ADMIN" || role === "SYSTEM_ADMIN";
  const all = list.data ?? [];
  const rows = treeRows(all);
  // The arrows move a category within its own sibling group, never across parents.
  const siblings = (category: LmsCategory) => childrenOf(all, category.parentId ?? null);
  const move = (category: LmsCategory, delta: number) => {
    const group = siblings(category);
    const index = group.findIndex((c) => c.id === category.id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= group.length) return;
    const next = [...group];
    [next[index], next[target]] = [next[target], next[index]];
    order.mutate({ parentId: category.parentId ?? null, ids: next.map((c) => c.id) });
  };

  return (
    <>
      <PageHeader
        title={t("courses.staff.categoriesTitle")}
        breadcrumbs={crumbs(t, t("courses.staff.categoriesTitle"))}
        actions={
          canEdit ? <Button onClick={() => setEditing({ titleEn: "", titleBn: "", parentId: null })}>{t("courses.staff.newCategory")}</Button> : null
        }
      />
      {list.isPending ? (
        <Skeleton variant="rows" count={3} />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title={t("courses.staff.noCategories")} body={t("courses.staff.noCategoriesBody")} />
      ) : (
        <Table
          rowKey={(row) => row.category.id}
          rows={rows}
          columns={[
            { key: "order", header: "#", cell: (row) => formatNumber(row.category.position + 1, locale), mobileHidden: true },
            {
              key: "title",
              header: t("courses.staff.colTitle"),
              cell: (row) => (
                <span className="flex items-center gap-1" style={{ paddingInlineStart: `${row.depth * 1.25}rem` }}>
                  {row.depth > 0 ? <span aria-hidden="true" className="text-muted">└</span> : null}
                  {pickTitle(row.category, locale)}
                </span>
              ),
            },
            { key: "courses", header: t("courses.staff.colCourses"), align: "end", cell: (row) => formatNumber(row.category.courseCount, locale) },
            {
              key: "actions",
              header: "",
              cell: (row) => {
                if (!canEdit) return null;
                const category = row.category;
                const group = siblings(category);
                const hasChildren = childrenOf(all, category.id).length > 0;
                const blocked = category.courseCount > 0 || hasChildren;
                const reason = category.courseCount > 0 ? t("courses.errors.categoryInUse") : hasChildren ? t("courses.staff.hasSubcategories") : undefined;
                return (
                  <span className="flex flex-wrap justify-end gap-1">
                    <Button variant="ghost" size="sm" aria-label={t("courses.staff.moveUp")} disabled={group[0]?.id === category.id} onClick={() => move(category, -1)}>↑</Button>
                    <Button variant="ghost" size="sm" aria-label={t("courses.staff.moveDown")} disabled={group[group.length - 1]?.id === category.id} onClick={() => move(category, 1)}>↓</Button>
                    <Button variant="ghost" size="sm" onClick={() => setEditing({ titleEn: "", titleBn: "", parentId: category.id })}>{t("courses.staff.newSubcategory")}</Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditing({ id: category.id, titleEn: category.titleEn, titleBn: category.titleBn, parentId: category.parentId ?? null })}
                    >
                      {t("courses.staff.edit")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={blocked}
                      title={reason}
                      onClick={() => remove.mutate(category.id, { onError: (error) => toast({ title: errorText(error), tone: "danger" }) })}
                    >
                      {t("courses.staff.remove")}
                    </Button>
                  </span>
                );
              },
            },
          ]}
        />
      )}
      {editing ? <CategoryDialog initial={editing} categories={all} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function CategoryDialog({ initial, categories, onClose }: { initial: EditingCategory; categories: LmsCategory[]; onClose: () => void }) {
  const { t, locale } = useLocale();
  const save = useSaveCategory();
  const errorText = useErrorText();
  const { toast } = useToast();
  const [value, setValue] = useState(initial);
  const valid = value.titleEn.trim() && value.titleBn.trim();
  // A category cannot sit under itself or under one of its own subcategories, so those are not offered as the parent.
  const below = initial.id ? subtreeIds(categories, initial.id) : new Set<string>();
  const parents = treeRows(categories).filter((row) => !below.has(row.category.id));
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
        <Field label={t("courses.staff.parentCategory")}>
          <Select value={value.parentId ?? ""} onChange={(event) => setValue({ ...value, parentId: event.target.value || null })}>
            <option value="">{t("courses.staff.topLevel")}</option>
            {parents.map((row) => (
              <option key={row.category.id} value={row.category.id}>
                {"— ".repeat(row.depth)}
                {pickTitle(row.category, locale)}
              </option>
            ))}
          </Select>
        </Field>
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
