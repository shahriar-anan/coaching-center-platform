"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "@/i18n/locale-context";
import { pickTitle } from "@/lib/format";
import { useErrorText } from "@/components/lms/shared/lms-common";
import { useSaveCategory, useStaffCategories, useStaffCategory } from "@/lib/api/lms/staff";
import { childrenOf, subtreeIds, treeRows } from "@/lib/api/lms/category-tree";
import type { LmsCategory } from "@/lib/api/lms/types";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { useUnsavedWarning } from "@/components/staff/catalog/use-unsaved-warning";

type FormState = { titleEn: string; titleBn: string; parentId: string };

/**
 * Create (no `id`) or edit one course category (V113). Both titles are always visible. The parent is any category, at any depth,
 * except this one and the ones under it. Under the edit page sit its subcategories, and a form to add one.
 */
export function CourseCategoryFormPage({ id, initialParentId = null }: { id?: string; initialParentId?: string | null }) {
  const { t, locale } = useLocale();
  const list = useStaffCategories();
  const one = useStaffCategory(id);

  if (list.isPending || (id !== undefined && one.isPending)) {
    return <Skeleton variant="card" count={2} />;
  }
  if (list.isError) {
    return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
  }
  if (id !== undefined && one.isError) {
    return <ErrorState error={one.error} onRetry={() => void one.refetch()} />;
  }

  const all = list.data ?? [];
  const current = id !== undefined ? one.data : undefined;
  const title = current ? pickTitle(current, locale) : t(id !== undefined ? "courses.staff.editCategory" : "courses.staff.newCategory");
  const crumbs = [
    { label: t("courses.staff.home"), href: "/staff" },
    { label: t("courses.staff.listTitle"), href: "/staff/courses" },
    { label: t("courses.staff.categoriesTitle"), href: "/staff/courses/categories" },
    { label: title },
  ];

  return (
    <>
      <PageHeader title={title} breadcrumbs={crumbs} />
      <CategoryFields key={current?.id ?? "new"} id={id} current={current} initialParentId={initialParentId} all={all} />
      {id !== undefined && current ? <SubcategoriesSection parentId={id} all={all} /> : null}
    </>
  );
}

function CategoryFields({
  id,
  current,
  initialParentId,
  all,
}: {
  id?: string;
  current?: LmsCategory;
  initialParentId: string | null;
  all: LmsCategory[];
}) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { toast } = useToast();
  const errorText = useErrorText();
  const save = useSaveCategory();
  const initial: FormState = current
    ? { titleEn: current.titleEn, titleBn: current.titleBn, parentId: current.parentId ?? "" }
    : { titleEn: "", titleBn: "", parentId: initialParentId ?? "" };
  const [form, setForm] = useState<FormState>(initial);
  const [baseline, setBaseline] = useState<FormState>(initial);
  const [formError, setFormError] = useState<string | null>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);
  useUnsavedWarning(dirty);

  // A category cannot sit under itself or under one of its own subcategories, so those are not offered as the parent.
  const excluded = id !== undefined ? subtreeIds(all, id) : new Set<string>();
  const options = treeRows(all).filter(({ category }) => !excluded.has(category.id));

  function set<K extends keyof FormState>(key: K, value: string) {
    setForm((state) => ({ ...state, [key]: value }));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const titleEn = form.titleEn.trim();
    const titleBn = form.titleBn.trim();
    if (!titleEn || !titleBn) {
      setFormError(t("courses.errors.titleRequired"));
      return;
    }
    try {
      const saved = await save.mutateAsync({ id, titleEn, titleBn, parentId: form.parentId || null });
      toast({ title: t("courses.categorySaved"), tone: "ok" });
      if (id === undefined) {
        router.replace(`/staff/courses/categories/${saved.id}`);
        return;
      }
      const next: FormState = { titleEn: saved.titleEn, titleBn: saved.titleBn, parentId: saved.parentId ?? "" };
      setForm(next);
      setBaseline(next);
    } catch (error) {
      setFormError(errorText(error));
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-3xl gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("courses.staff.titleEn")} required>
          <TextInput value={form.titleEn} onChange={(e) => set("titleEn", e.target.value)} dir="ltr" />
        </Field>
        <Field label={t("courses.staff.titleBn")} required>
          <TextInput value={form.titleBn} onChange={(e) => set("titleBn", e.target.value)} />
        </Field>
      </div>
      <Field label={t("courses.staff.parentCategory")} hint={t("courses.staff.parentHint")}>
        <Select value={form.parentId} onChange={(e) => set("parentId", e.target.value)}>
          <option value="">{t("courses.staff.topLevel")}</option>
          {options.map(({ category, depth }) => (
            <option key={category.id} value={category.id}>
              {`${"— ".repeat(depth)}${pickTitle(category, locale)}`}
            </option>
          ))}
        </Select>
      </Field>

      {formError ? (
        <p role="alert" className="text-meta text-danger">
          {formError}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={save.isPending} disabled={save.isPending}>
          {t("courses.staff.save")}
        </Button>
        {dirty ? (
          <span className="text-meta text-warn" role="status">
            {t("staffCatalog.categoryForm.dirty")}
          </span>
        ) : null}
      </div>
    </form>
  );
}

/** The subcategories under one course category, and a form to add another one under it (as the exam category page). */
function SubcategoriesSection({ parentId, all }: { parentId: string; all: LmsCategory[] }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useErrorText();
  const save = useSaveCategory();
  const [titleEn, setTitleEn] = useState("");
  const [titleBn, setTitleBn] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const children = childrenOf(all, parentId);

  async function onAdd(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const en = titleEn.trim();
    const bn = titleBn.trim();
    if (!en || !bn) {
      setFormError(t("courses.errors.titleRequired"));
      return;
    }
    try {
      await save.mutateAsync({ parentId, titleEn: en, titleBn: bn });
      toast({ title: t("courses.subcategoryAdded"), tone: "ok" });
      setTitleEn("");
      setTitleBn("");
    } catch (error) {
      setFormError(errorText(error));
    }
  }

  return (
    <section aria-labelledby="course-subcategories-heading" className="mt-10 grid max-w-3xl gap-5">
      <h2 id="course-subcategories-heading" className="text-card-title font-semibold text-text">
        {t("courses.staff.subcategoriesTitle")}
      </h2>

      {children.length === 0 ? (
        <p className="text-meta text-muted">{t("courses.staff.noSubcategories")}</p>
      ) : (
        <ul className="grid gap-2">
          {children.map((child) => (
            <li key={child.id}>
              <Link href={`/staff/courses/categories/${child.id}`} className="font-medium text-text hover:underline">
                {pickTitle(child, locale)}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={onAdd} noValidate className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("courses.staff.titleEn")} required>
            <TextInput value={titleEn} onChange={(e) => setTitleEn(e.target.value)} dir="ltr" />
          </Field>
          <Field label={t("courses.staff.titleBn")} required>
            <TextInput value={titleBn} onChange={(e) => setTitleBn(e.target.value)} />
          </Field>
        </div>

        {formError ? (
          <p role="alert" className="text-meta text-danger">
            {formError}
          </p>
        ) : null}

        <div>
          <Button type="submit" loading={save.isPending} disabled={save.isPending}>
            {t("courses.staff.newSubcategory")}
          </Button>
        </div>
      </form>
    </section>
  );
}
