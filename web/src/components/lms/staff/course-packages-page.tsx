"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatMoney, formatNumber, pickTitle } from "@/lib/format";
import {
  useDeletePackage,
  usePackageAction,
  usePackageCourseOptions,
  useSavePackage,
  useStaffCategories,
  useStaffPackage,
  useStaffPackages,
} from "@/lib/api/lms/staff";
import { categoryPathLabel, subtreeIds } from "@/lib/api/lms/category-tree";
import { discountActive, discounted } from "@/lib/api/lms/money";
import type { LmsCategory, LmsPackageInput, LmsStaffPackage, LmsStaffPackageCourse } from "@/lib/api/lms/types";
import { CourseCover, useErrorText, useLmsRole } from "@/components/lms/shared/lms-common";
import { LmsFileDrop } from "@/components/lms/shared/lms-file-drop";
import { CourseCategoryPicker } from "@/components/lms/staff/course-category-picker";
import { useUnsavedWarning } from "@/components/staff/catalog/use-unsaved-warning";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DateTimeInput } from "@/components/ui/date-time-input";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { NumberInput } from "@/components/ui/number-input";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";

const MAX_IMAGE = 5 * 1024 * 1024;

const LIST = "/staff/courses/packages";

function useCrumbs(last?: string) {
  const { t } = useLocale();
  return [
    { label: t("courses.staff.home"), href: "/staff" },
    { label: t("courses.staff.listTitle"), href: "/staff/courses" },
    ...(last ? [{ label: t("courses.packages.staffTitle"), href: LIST }, { label: last }] : [{ label: t("courses.packages.staffTitle") }]),
  ];
}

/** `/staff/courses/packages`: every course package with its courses, price, status and sales. */
export function CoursePackagesPage() {
  const { t, locale } = useLocale();
  const packages = useStaffPackages();
  const categories = useStaffCategories();
  const crumbs = useCrumbs();
  const rows = packages.data ?? [];

  return (
    <>
      <PageHeader title={t("courses.packages.staffTitle")} breadcrumbs={crumbs} actions={<Button href={`${LIST}/new`}>{t("courses.packages.new")}</Button>} />
      <p className="-mt-2 mb-4 text-meta text-muted">{t("courses.packages.staffIntro")}</p>
      {packages.isPending ? (
        <Skeleton variant="rows" count={4} />
      ) : packages.isError ? (
        <ErrorState error={packages.error} onRetry={() => void packages.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={t("courses.packages.none")}
          body={t("courses.packages.noneBody")}
          action={<Button href={`${LIST}/new`}>{t("courses.packages.new")}</Button>}
        />
      ) : (
        <Table<LmsStaffPackage>
          rowKey={(row) => row.id}
          rows={rows}
          columns={[
            {
              key: "title",
              header: t("courses.packages.colTitle"),
              cell: (row) => (
                <span className="grid gap-0.5">
                  <Link href={`${LIST}/${row.id}`} className="font-semibold text-accent underline-offset-2 hover:underline">
                    {pickTitle(row, locale)}
                  </Link>
                  {row.categoryId ? (
                    <span className="text-meta text-muted">{categoryPathLabel(categories.data ?? [], row.categoryId, locale)}</span>
                  ) : null}
                </span>
              ),
            },
            {
              key: "courses",
              header: t("courses.packages.colCourses"),
              mobileHidden: true,
              cell: (row) => (
                <span className="text-meta text-muted">{row.courses.map((course) => pickTitle(course, locale)).join(", ")}</span>
              ),
            },
            {
              key: "price",
              header: t("courses.packages.colPrice"),
              align: "end",
              cell: (row) => <PackagePrice pack={row} />,
            },
            {
              key: "status",
              header: t("courses.packages.colStatus"),
              cell: (row) => (
                <span className="flex flex-wrap gap-1.5">
                  <Pill tone={row.status === "PUBLISHED" ? "ok" : "warn"}>{t(`courses.packages.status.${row.status}`)}</Pill>
                  {row.popular ? <Pill tone="accent">{t("courses.card.popular")}</Pill> : null}
                </span>
              ),
            },
            { key: "sold", header: t("courses.packages.colSold"), align: "end", mobileHidden: true, cell: (row) => formatNumber(row.soldCount, locale) },
          ]}
        />
      )}
    </>
  );
}

/** The price a student pays today, with the list price struck through while a discount is on. */
function PackagePrice({ pack }: { pack: LmsStaffPackage }) {
  const { locale } = useLocale();
  const active = discountActive(pack.discountPercent, pack.discountEndsAt);
  if (!active) return <span className="tabular-nums">{formatMoney(pack.price, locale)}</span>;
  return (
    <span className="grid justify-items-end tabular-nums">
      <span className="font-semibold">{formatMoney(discounted(pack.price, pack.discountPercent), locale)}</span>
      <s className="text-meta text-muted">{formatMoney(pack.price, locale)}</s>
    </span>
  );
}

type Form = LmsPackageInput;

const EMPTY: Form = {
  categoryId: null,
  titleEn: "",
  titleBn: "",
  descriptionEn: "",
  descriptionBn: "",
  coverUrl: null,
  price: 0,
  discountPercent: null,
  discountEndsAt: null,
  popular: false,
  courseIds: [],
};

function formOf(pack: LmsStaffPackage): Form {
  return {
    categoryId: pack.categoryId,
    titleEn: pack.titleEn,
    titleBn: pack.titleBn,
    descriptionEn: pack.descriptionEn,
    descriptionBn: pack.descriptionBn,
    coverUrl: pack.coverUrl,
    price: pack.price,
    discountPercent: pack.discountPercent,
    discountEndsAt: pack.discountEndsAt,
    popular: pack.popular,
    courseIds: pack.courses.map((course) => course.id),
  };
}

/** `/staff/courses/packages/new` and `/staff/courses/packages/<id>`: a package's details, its courses in order, and its price. */
export function CoursePackageEditorPage({ id }: { id?: string }) {
  const { t, locale } = useLocale();
  const one = useStaffPackage(id);
  const options = usePackageCourseOptions();
  const categories = useStaffCategories();

  if ((id && one.isPending) || options.isPending || categories.isPending) return <Skeleton variant="card" count={3} />;
  if (id && one.isError) return <ErrorState error={one.error} onRetry={() => void one.refetch()} />;
  if (options.isError) return <ErrorState error={options.error} onRetry={() => void options.refetch()} />;

  const current = id ? one.data : undefined;
  return (
    <Editor
      key={current?.updatedAt ?? "new"}
      current={current}
      options={options.data ?? []}
      title={current ? pickTitle(current, locale) : t("courses.packages.newTitle")}
    />
  );
}

function Editor({ current, options, title }: { current?: LmsStaffPackage; options: LmsStaffPackageCourse[]; title: string }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { toast } = useToast();
  const errorText = useErrorText();
  const role = useLmsRole();
  const crumbs = useCrumbs(title);
  const categories = useStaffCategories();
  const save = useSavePackage();
  const action = usePackageAction();
  const remove = useDeletePackage();
  const initial = current ? formOf(current) : EMPTY;
  const [form, setForm] = useState<Form>(initial);
  const [baseline, setBaseline] = useState<Form>(initial);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);
  useUnsavedWarning(dirty);

  // Courses already in the package keep showing even if they left the options list (archived since).
  const known = new Map<string, LmsStaffPackageCourse>();
  for (const course of current?.courses ?? []) known.set(course.id, course);
  for (const course of options) known.set(course.id, course);
  const chosen = form.courseIds.map((courseId) => known.get(courseId)).filter((course): course is LmsStaffPackageCourse => !!course);
  const addable = options.filter((course) => !form.courseIds.includes(course.id));
  const worth = chosen.reduce((sum, course) => sum + course.price, 0);
  const pays = discounted(form.price, form.discountPercent);

  const set = (patch: Partial<Form>) => setForm((state) => ({ ...state, ...patch }));
  function move(index: number, by: number) {
    const ids = [...form.courseIds];
    const [item] = ids.splice(index, 1);
    ids.splice(index + by, 0, item);
    set({ courseIds: ids });
  }

  async function onSave(event?: React.FormEvent) {
    event?.preventDefault();
    setError(null);
    if (!form.titleEn.trim() || !form.titleBn.trim()) {
      setError(t("courses.errors.titleRequired"));
      return null;
    }
    try {
      const saved = await save.mutateAsync({ ...form, id: current?.id });
      toast({ title: t("courses.packages.saved"), tone: "ok" });
      if (!current) {
        router.replace(`${LIST}/${saved.id}`);
        return saved;
      }
      const next = formOf(saved);
      setForm(next);
      setBaseline(next);
      return saved;
    } catch (failure) {
      setError(errorText(failure));
      return null;
    }
  }

  async function onAction(kind: "publish" | "unpublish") {
    if (!current) return;
    setError(null);
    try {
      await action.mutateAsync({ id: current.id, action: kind });
      toast({ title: t(kind === "publish" ? "courses.packages.published" : "courses.packages.unpublished"), tone: "ok" });
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  const published = current?.status === "PUBLISHED";
  const canPublish = !!current && !dirty && current.courses.length >= 2;

  return (
    <>
      <PageHeader
        title={title}
        breadcrumbs={crumbs}
        actions={
          current ? (
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={published ? "ok" : "warn"}>{t(`courses.packages.status.${current.status}`)}</Pill>
              {published ? (
                <Button variant="secondary" loading={action.isPending} onClick={() => void onAction("unpublish")}>
                  {t("courses.packages.unpublish")}
                </Button>
              ) : (
                <Button loading={action.isPending} disabled={!canPublish} onClick={() => void onAction("publish")}>
                  {t("courses.packages.publish")}
                </Button>
              )}
            </div>
          ) : null
        }
      />

      <form onSubmit={onSave} noValidate className="grid max-w-4xl gap-5">
        <section aria-labelledby="pkg-details" className="grid gap-4 rounded-card border border-border bg-card p-4">
          <h2 id="pkg-details" className="text-card-title font-bold">{t("courses.packages.sectionDetails")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("courses.staff.titleEn")} required>
              <TextInput value={form.titleEn} onChange={(e) => set({ titleEn: e.target.value })} dir="ltr" />
            </Field>
            <Field label={t("courses.staff.titleBn")} required>
              <TextInput value={form.titleBn} onChange={(e) => set({ titleBn: e.target.value })} />
            </Field>
            <Field label={t("courses.packages.descriptionEn")}>
              <Textarea rows={4} value={form.descriptionEn} onChange={(e) => set({ descriptionEn: e.target.value })} dir="ltr" />
            </Field>
            <Field label={t("courses.packages.descriptionBn")}>
              <Textarea rows={4} value={form.descriptionBn} onChange={(e) => set({ descriptionBn: e.target.value })} />
            </Field>
            <Field label={t("courses.staff.category")} hint={t("courses.packages.categoryHint")}>
              <CourseCategoryPicker categories={categories.data ?? []} value={form.categoryId} onChange={(categoryId) => set({ categoryId })} />
            </Field>
            <div className="flex items-end pb-2">
              <Switch checked={form.popular} onCheckedChange={(popular) => set({ popular })} label={t("courses.packages.popular")} showLabel />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid content-start gap-2">
              <p className="text-meta font-medium text-text">{t("courses.staff.cover")}</p>
              <p className="text-meta text-muted">{t("courses.staff.coverHint")}</p>
              <LmsFileDrop kind="IMAGE" accept="image" maxBytes={MAX_IMAGE} id="package-cover" onUploaded={(uploaded) => set({ coverUrl: uploaded.url })} />
              {form.coverUrl ? (
                <div>
                  <Button variant="ghost" size="sm" onClick={() => set({ coverUrl: null })}>{t("courses.staff.removeCover")}</Button>
                </div>
              ) : null}
            </div>
            <CourseCover src={form.coverUrl} title={pickTitle(form, locale) || t("courses.packages.newTitle")} />
          </div>
        </section>

        <section aria-labelledby="pkg-courses" className="grid gap-3 rounded-card border border-border bg-card p-4">
          <h2 id="pkg-courses" className="text-card-title font-bold">{t("courses.packages.sectionCourses")}</h2>
          <p className="text-meta text-muted">{t("courses.packages.coursesHint")}</p>
          {chosen.length === 0 ? (
            <p className="text-meta text-muted">{t("courses.packages.noCourses")}</p>
          ) : (
            <ol className="grid gap-2">
              {chosen.map((course, index) => (
                <li key={course.id} className="flex items-center gap-3 rounded-control border border-border bg-bg px-3 py-2">
                  <span className="w-6 text-center text-meta font-semibold tabular-nums text-muted">{formatNumber(index + 1, locale)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-text">{pickTitle(course, locale)}</span>
                    {course.status !== "PUBLISHED" ? (
                      <span className="text-meta text-warn">{t(`courses.status.${course.status}`)}</span>
                    ) : null}
                  </span>
                  <span className="text-meta tabular-nums text-muted">{formatMoney(course.price, locale)}</span>
                  <IconButton type="button" label={t("courses.packages.moveUp")} disabled={index === 0} onClick={() => move(index, -1)} icon={<ArrowUp aria-hidden className="size-4" />} />
                  <IconButton type="button" label={t("courses.packages.moveDown")} disabled={index === chosen.length - 1} onClick={() => move(index, 1)} icon={<ArrowDown aria-hidden className="size-4" />} />
                  <IconButton type="button" label={t("courses.packages.remove")} onClick={() => set({ courseIds: form.courseIds.filter((x) => x !== course.id) })} icon={<X aria-hidden className="size-4" />} />
                </li>
              ))}
            </ol>
          )}
          {addable.length === 0 ? (
            <p className="text-meta text-muted">{t("courses.packages.noOptions")}</p>
          ) : (
            <PackageCoursePicker
              courses={addable}
              categories={categories.data ?? []}
              onAdd={(courseId) => set({ courseIds: [...form.courseIds, courseId] })}
            />
          )}
        </section>

        <section aria-labelledby="pkg-price" className="grid gap-4 rounded-card border border-border bg-card p-4">
          <h2 id="pkg-price" className="text-card-title font-bold">{t("courses.packages.sectionPrice")}</h2>
          <div className="grid items-start gap-4 sm:grid-cols-3">
            <Field label={t("courses.packages.price")} required>
              <NumberInput min={1} step={1} value={form.price || ""} onChange={(e) => set({ price: Math.max(0, Number(e.target.value) || 0) })} />
            </Field>
            <Field label={t("courses.staff.discount")} hint={t("courses.staff.discountHint")}>
              <NumberInput
                min={1}
                max={99}
                step={1}
                value={form.discountPercent ?? ""}
                onChange={(e) =>
                  set({
                    discountPercent: e.target.value ? Math.min(99, Math.max(1, Number(e.target.value))) : null,
                    ...(e.target.value ? {} : { discountEndsAt: null }),
                  })
                }
              />
            </Field>
            <Field label={t("courses.staff.discountEnds")}>
              <DateTimeInput value={form.discountEndsAt} disabled={form.discountPercent == null} onChange={(iso) => set({ discountEndsAt: iso })} clearable futureOnly />
            </Field>
          </div>
          {chosen.length > 0 ? (
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-meta text-muted">
              <span>{t("courses.packages.worth", { amount: formatMoney(worth, locale) ?? "" })}</span>
              {form.price > 0 && worth > pays ? (
                <span className="font-semibold text-ok">{t("courses.packages.saving", { amount: formatMoney(worth - pays, locale) ?? "" })}</span>
              ) : null}
            </p>
          ) : null}
        </section>

        {current && current.soldCount > 0 ? (
          <p className="text-meta text-muted">{t("courses.packages.soldNote", { count: formatNumber(current.soldCount, locale) })}</p>
        ) : null}
        {current && !published && current.courses.length < 2 ? (
          <p className="text-meta text-muted">{t("courses.packages.publishNeeds")}</p>
        ) : null}
        {error ? (
          <p role="alert" className="text-meta text-danger">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={save.isPending} disabled={save.isPending}>
            {t("courses.packages.save")}
          </Button>
          {dirty ? (
            <span className="text-meta text-warn" role="status">
              {t("courses.packages.unsaved")}
            </span>
          ) : null}
          {current && role === "MASTER_ADMIN" && current.soldCount === 0 ? (
            <Button variant="ghost" className="ms-auto text-danger" onClick={() => setDeleting(true)}>
              {t("courses.packages.delete")}
            </Button>
          ) : null}
        </div>
      </form>

      {current ? (
        <ConfirmDialog
          open={deleting}
          onOpenChange={setDeleting}
          title={t("courses.packages.deleteTitle")}
          body={t("courses.packages.deleteBody")}
          confirmLabel={t("courses.packages.delete")}
          tone="danger"
          onConfirm={async () => {
            await remove.mutateAsync(current.id);
            toast({ title: t("courses.packages.deleted"), tone: "ok" });
            router.replace(LIST);
          }}
        />
      ) : null}
    </>
  );
}

/**
 * Adds courses to a package, as the category picker picks a category: type to search every course by its title (English or
 * Bangla), or narrow the list step by step by category, then add a course with its button. A category takes its subcategories too.
 */
function PackageCoursePicker({
  courses,
  categories,
  onAdd,
}: {
  courses: LmsStaffPackageCourse[];
  categories: LmsCategory[];
  onAdd: (courseId: string) => void;
}) {
  const { t, locale } = useLocale();
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const q = query.trim().toLowerCase();
  const branch = categoryId ? subtreeIds(categories, categoryId) : null;
  const shown = courses.filter((course) => {
    if (q) return `${course.titleEn} ${course.titleBn}`.toLowerCase().includes(q);
    return !branch || (course.categoryId !== null && branch.has(course.categoryId));
  });

  return (
    <div className="grid gap-3 rounded-control border border-border bg-bg p-3">
      <p className="text-meta font-medium text-text">{t("courses.packages.chooseCourse")}</p>
      <SearchInput value={query} onChange={setQuery} placeholder={t("courses.packages.searchCourses")} />
      {q ? null : (
        <div className="grid gap-1">
          <p className="text-meta text-muted">{t("courses.packages.byCategory")}</p>
          <CourseCategoryPicker categories={categories} value={categoryId} onChange={setCategoryId} />
        </div>
      )}
      {shown.length === 0 ? (
        <p className="px-1 text-meta text-muted">{t("courses.packages.noCourseMatch")}</p>
      ) : (
        <ul aria-label={t("courses.packages.chooseCourse")} className="max-h-72 divide-y divide-border overflow-y-auto rounded-control border border-border bg-card">
          {shown.map((course) => (
            <li key={course.id} className="flex items-center gap-3 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-text">{pickTitle(course, locale)}</span>
                <span className="block truncate text-meta text-muted">
                  {course.categoryId ? categoryPathLabel(categories, course.categoryId, locale) : t("courses.staff.noCategory")}
                </span>
              </span>
              <span className="text-meta tabular-nums text-muted">{formatMoney(course.price, locale)}</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  onAdd(course.id);
                  setQuery("");
                }}
              >
                {t("courses.packages.addCourse")}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
