"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatMoney, formatNumber, pickTitle } from "@/lib/format";
import { useCreateCourse, useStaffCategories, useStaffCourses, useStaffPayments, useMarkReviewed, type StaffLmsPayment } from "@/lib/api/lms/staff";
import { useLmsRole, useErrorText } from "@/components/lms/shared/lms-common";
import { takenByLabel } from "@/components/lms/shared/taken-by";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import type { LmsCategory, LmsCourseStatus } from "@/lib/api/lms/types";
import { categoryPathLabel, treeRows } from "@/lib/api/lms/category-tree";

const STATUS_TONE: Record<LmsCourseStatus, "ok" | "warn" | "muted"> = { PUBLISHED: "ok", DRAFT: "warn", ARCHIVED: "muted" };

/** `/staff/courses`: every course with its status, enrolled students and income; a "To review" tab for the System Admin's office payments. */
export function CoursesListPage() {
  const { t, locale } = useLocale();
  const role = useLmsRole();
  const [tab, setTab] = useState<"courses" | "review">("courses");
  const [creating, setCreating] = useState(false);
  const courses = useStaffCourses();
  const categories = useStaffCategories();
  const categoryName = (id: string | null) => {
    const label = id ? categoryPathLabel(categories.data ?? [], id, locale) : "";
    return label || t("courses.staff.noCategory");
  };

  return (
    <>
      <PageHeader
        title={t("courses.staff.listTitle")}
        breadcrumbs={[{ label: t("courses.staff.home"), href: "/staff" }, { label: t("courses.staff.listTitle") }]}
        actions={
          role === "MASTER_ADMIN" || role === "SYSTEM_ADMIN" ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" href="/staff/courses/grant">{t("courses.staff.grant")}</Button>
              <Button onClick={() => setCreating(true)}>{t("courses.staff.new")}</Button>
            </div>
          ) : null
        }
      />
      <Tabs
        ariaLabel={t("courses.staff.tabsLabel")}
        value={tab}
        onChange={(value) => setTab(value as "courses" | "review")}
        tabs={[
          { value: "courses", label: t("courses.staff.tabCourses"), badge: courses.data?.length },
          ...(role === "MASTER_ADMIN" || role === "SYSTEM_ADMIN" ? [{ value: "review", label: t("courses.staff.tabReview") }] : []),
        ]}
      />
      <div className="mt-4">
        {tab === "review" ? (
          <ToReview />
        ) : courses.isPending ? (
          <Skeleton variant="rows" count={4} />
        ) : courses.isError ? (
          <ErrorState error={courses.error} onRetry={() => void courses.refetch()} />
        ) : (courses.data ?? []).length === 0 ? (
          <EmptyState title={t("courses.staff.none")} body={t(role === "INSTRUCTOR" ? "courses.staff.noneTeacher" : "courses.staff.noneBody")} />
        ) : (
          <Table
            rowKey={(row) => row.id}
            rows={courses.data ?? []}
            columns={[
              {
                key: "title",
                header: t("courses.staff.colTitle"),
                cell: (row) => (
                  <Link href={`/staff/courses/${row.id}`} className="font-semibold text-accent underline-offset-2 hover:underline">
                    {pickTitle(row, locale)}
                  </Link>
                ),
              },
              { key: "category", header: t("courses.staff.colCategory"), cell: (row) => categoryName(row.categoryId), mobileHidden: true },
              {
                key: "status",
                header: t("courses.staff.colStatus"),
                cell: (row) => (
                  <span className="flex flex-wrap gap-1.5">
                    <Pill tone={STATUS_TONE[row.status]}>{t(`courses.status.${row.status}`)}</Pill>
                    {row.changesWaiting ? <Pill tone="accent">{t("courses.staff.changesWaiting")}</Pill> : null}
                  </span>
                ),
              },
              { key: "price", header: t("courses.staff.colPrice"), align: "end", cell: (row) => (row.price > 0 ? formatMoney(row.price, locale) : t("courses.staff.free")), mobileHidden: true },
              { key: "enrolled", header: t("courses.staff.colEnrolled"), align: "end", cell: (row) => formatNumber(row.enrolled, locale), mobileHidden: true },
              { key: "income", header: t("courses.staff.colIncome"), align: "end", cell: (row) => formatMoney(row.income, locale), mobileHidden: true },
            ]}
          />
        )}
      </div>
      {creating ? <CreateCourse onClose={() => setCreating(false)} categories={categories.data ?? []} /> : null}
    </>
  );
}

function CreateCourse({ onClose, categories }: { onClose: () => void; categories: LmsCategory[] }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { toast } = useToast();
  const errorText = useErrorText();
  const create = useCreateCourse();
  const [titleEn, setTitleEn] = useState("");
  const [titleBn, setTitleBn] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const valid = titleEn.trim() && titleBn.trim();
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t("courses.staff.newTitle")}
      description={t("courses.staff.newBody")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("courses.staff.cancel")}</Button>
          <Button
            disabled={!valid}
            loading={create.isPending}
            onClick={() =>
              create.mutate(
                { titleEn: titleEn.trim(), titleBn: titleBn.trim(), categoryId: categoryId || null },
                {
                  onSuccess: (result) => router.push(`/staff/courses/${result.id}`),
                  onError: (error) => toast({ title: errorText(error), tone: "danger" }),
                },
              )
            }
          >
            {t("courses.staff.create")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label={t("courses.staff.titleEn")} required>
          <TextInput value={titleEn} onChange={(event) => setTitleEn(event.target.value)} />
        </Field>
        <Field label={t("courses.staff.titleBn")} required>
          <TextInput value={titleBn} onChange={(event) => setTitleBn(event.target.value)} />
        </Field>
        <Field label={t("courses.staff.category")}>
          <Select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">{t("courses.staff.noCategory")}</option>
            {treeRows(categories).map(({ category }) => (
              <option key={category.id} value={category.id}>{categoryPathLabel(categories, category.id, locale)}</option>
            ))}
          </Select>
        </Field>
      </div>
    </Dialog>
  );
}

/** The office payments a System Admin recorded: they unlocked at once, and the Master Admin looks at them here (D7). */
function ToReview() {
  const { t, locale } = useLocale();
  const role = useLmsRole();
  const payments = useStaffPayments("TO_REVIEW");
  const mark = useMarkReviewed();
  const { toast } = useToast();
  const rows = payments.data ?? [];
  if (payments.isPending) return <Skeleton variant="rows" count={3} />;
  if (payments.isError) return <ErrorState error={payments.error} onRetry={() => void payments.refetch()} />;
  if (rows.length === 0) return <EmptyState title={t("courses.staff.reviewNone")} body={t("courses.staff.reviewNoneBody")} />;
  return (
    <Table<StaffLmsPayment>
      rowKey={(row) => row.id}
      rows={rows}
      columns={[
        { key: "date", header: t("courses.staff.colDate"), cell: (row) => formatDate(row.paidOn, locale, { year: "auto" }) },
        { key: "student", header: t("courses.staff.colStudent"), cell: (row) => row.student.name },
        { key: "course", header: t("courses.staff.colCourse"), cell: (row) => pickTitle({ titleEn: row.courseTitleEn, titleBn: row.courseTitleBn }, locale), mobileHidden: true },
        { key: "amount", header: t("courses.staff.colAmount"), align: "end", cell: (row) => formatMoney(row.amount, locale) },
        { key: "by", header: t("courses.staff.colRecordedBy"), cell: (row) => takenByLabel(row.recordedBy, t("courses.staff.byStaff")) ?? "", mobileHidden: true },
        {
          key: "action",
          header: "",
          cell: (row) =>
            role === "MASTER_ADMIN" ? (
              <Button
                size="sm"
                variant="secondary"
                loading={mark.isPending && mark.variables === row.id}
                onClick={() =>
                  mark.mutate(row.id, {
                    onSuccess: () => toast({ title: t("courses.staff.reviewed"), tone: "ok" }),
                  })
                }
              >
                {t("courses.staff.markReviewed")}
              </Button>
            ) : null,
        },
      ]}
    />
  );
}
