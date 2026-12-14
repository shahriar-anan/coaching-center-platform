"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber, pickTitle } from "@/lib/format";
import { useErrorText, useLmsRole } from "@/components/lms/shared/lms-common";
import { cn } from "@/components/ui/cn";
import { useDeleteCategory, useOrderCategories, useStaffCategories } from "@/lib/api/lms/staff";
import { childrenOf } from "@/lib/api/lms/category-tree";
import type { LmsCategory } from "@/lib/api/lms/types";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { fx } from "@/components/ui/fx";
import { StatusPill } from "@/components/staff/catalog/status-pill";

/** A course category is published when one of its own courses is, else a draft (as an exam category is by its modules). */
function statusOf(category: LmsCategory) {
  return (category.publishedCourseCount ?? 0) > 0 ? "PUBLISHED" : "DRAFT";
}

/** A category is kept by a search when its title or the title of any category under it matches. */
function matches(all: LmsCategory[], category: LmsCategory, query: string): boolean {
  const q = query.toLowerCase();
  const own = `${category.titleEn} ${category.titleBn}`.toLowerCase().includes(q);
  return own || childrenOf(all, category.id).some((child) => matches(all, child, query));
}

type RowProps = {
  all: LmsCategory[];
  category: LmsCategory;
  depth: number;
  query: string;
  collapsed: Set<string>;
  onToggle: (id: string) => void;
  onMove: (category: LmsCategory, delta: number) => void;
  canEdit: boolean;
  canDelete: boolean;
};

function Row({ all, category, depth, query, collapsed, onToggle, onMove, canEdit, canDelete }: RowProps) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useErrorText();
  const remove = useDeleteCategory();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const children = childrenOf(all, category.id);
  const group = childrenOf(all, category.parentId ?? null);
  const index = group.findIndex((c) => c.id === category.id);
  const hasChildren = children.length > 0;
  const isOpen = query ? true : !collapsed.has(category.id);
  const shownChildren = query ? children.filter((child) => matches(all, child, query)) : children;
  const name = pickTitle(category, locale);
  // The Master Admin deletes only an empty category: no course in it and no subcategory under it (the API refuses the rest).
  const blockedReason =
    category.courseCount > 0 ? t("courses.errors.categoryInUse") : hasChildren ? t("courses.staff.hasSubcategories") : null;

  return (
    <li>
      <div
        className="flex flex-wrap items-center gap-2 border-b border-border py-2.5 ps-[calc(var(--depth)*1.25rem)] pe-2"
        style={{ "--depth": depth } as React.CSSProperties}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggle(category.id)}
            aria-expanded={isOpen}
            aria-label={isOpen ? t("courses.staff.hideSubcategories") : t("courses.staff.showSubcategories")}
            className={cn("inline-flex size-10 items-center justify-center rounded-control text-muted fx-transition hover:bg-bg", fx.tint, fx.pressIcon)}
          >
            {isOpen ? <ChevronDown aria-hidden="true" className="size-4" /> : <ChevronRight aria-hidden="true" className="size-4" />}
          </button>
        ) : (
          <span aria-hidden="true" className="inline-block size-10" />
        )}
        <Link href={`/staff/courses/categories/${category.id}`} className="min-w-0 flex-1 font-medium text-text hover:underline">
          {name}
        </Link>
        <span className="text-meta text-muted">
          {t("courses.staff.categoryCourses", { count: formatNumber(category.courseCount, locale) })}
        </span>
        <StatusPill status={statusOf(category)} />
        {canEdit ? (
          <span className="flex flex-wrap items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              aria-label={t("courses.staff.moveUp")}
              disabled={index <= 0}
              onClick={() => onMove(category, -1)}
            >
              ↑
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={t("courses.staff.moveDown")}
              disabled={index < 0 || index >= group.length - 1}
              onClick={() => onMove(category, 1)}
            >
              ↓
            </Button>
            <Button variant="ghost" size="sm" href={`/staff/courses/categories/new?parent=${category.id}`}>
              {t("courses.staff.newSubcategory")}
            </Button>
            <Button variant="ghost" size="sm" href={`/staff/courses/categories/${category.id}`}>
              {t("courses.staff.edit")}
            </Button>
            {canDelete ? (
              // The reason shows as a tooltip on hover, not as text: disabled buttons do not always show their own tooltip, so the wrapper carries it.
              <span title={blockedReason ?? undefined} className="inline-flex">
                <Button variant="danger" size="sm" disabled={blockedReason !== null} onClick={() => setConfirmDelete(true)}>
                  {t("courses.staff.remove")}
                </Button>
              </span>
            ) : null}
          </span>
        ) : null}
      </div>

      {canDelete ? (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={t("courses.deleteCategoryTitle", { name })}
          body={t("courses.deleteCategoryBody")}
          confirmLabel={t("courses.deleteCategoryConfirm")}
          tone="danger"
          onConfirm={async () => {
            try {
              await remove.mutateAsync(category.id);
              toast({ title: t("courses.categoryDeleted"), tone: "ok" });
            } catch (error) {
              throw new Error(errorText(error));
            }
          }}
        />
      ) : null}

      {hasChildren && isOpen ? (
        <ul className="grid">
          {shownChildren.map((child) => (
            <Row
              key={child.id}
              all={all}
              category={child}
              depth={depth + 1}
              query={query}
              collapsed={collapsed}
              onToggle={onToggle}
              onMove={onMove}
              canEdit={canEdit}
              canDelete={canDelete}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** `/staff/courses/categories`: the course categories as a tree (V113), with search, arrows to order a sibling group, and Delete for the Master Admin only. */
export function CourseCategoriesPage() {
  const { t } = useLocale();
  const role = useLmsRole();
  const list = useStaffCategories();
  const order = useOrderCategories();
  const errorText = useErrorText();
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const canEdit = role === "MASTER_ADMIN" || role === "SYSTEM_ADMIN";
  const canDelete = role === "MASTER_ADMIN";
  const all = list.data ?? [];
  const roots = childrenOf(all, null);
  const shownRoots = query ? roots.filter((category) => matches(all, category, query)) : roots;

  const crumbs = [
    { label: t("courses.staff.home"), href: "/staff" },
    { label: t("courses.staff.listTitle"), href: "/staff/courses" },
    { label: t("courses.staff.categoriesTitle") },
  ];

  function toggle(id: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  // The arrows move a category within its own sibling group, never across parents.
  function move(category: LmsCategory, delta: number) {
    const group = childrenOf(all, category.parentId ?? null);
    const index = group.findIndex((c) => c.id === category.id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= group.length) return;
    const next = [...group];
    [next[index], next[target]] = [next[target], next[index]];
    order.mutate(
      { parentId: category.parentId ?? null, ids: next.map((c) => c.id) },
      { onError: (error) => toast({ title: errorText(error), tone: "danger" }) },
    );
  }

  return (
    <>
      <PageHeader
        title={t("courses.staff.categoriesTitle")}
        breadcrumbs={crumbs}
        actions={canEdit ? <Button href="/staff/courses/categories/new">{t("courses.staff.newCategory")}</Button> : null}
      />
      {list.isPending ? (
        <Skeleton variant="rows" count={6} />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : roots.length === 0 ? (
        <EmptyState
          title={t("courses.staff.noCategories")}
          body={t("courses.staff.noCategoriesBody")}
          action={canEdit ? <Button href="/staff/courses/categories/new">{t("courses.staff.newCategory")}</Button> : undefined}
        />
      ) : (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={query} onChange={setQuery} placeholder={t("courses.staff.categorySearch")} />
            {query ? (
              <Button variant="ghost" onClick={() => setQuery("")}>
                {t("staffCatalog.filters.reset")}
              </Button>
            ) : null}
          </div>
          {shownRoots.length === 0 ? (
            <EmptyState title={t("courses.staff.noCategoryMatch")} />
          ) : (
            <div className="rounded-card border border-border bg-card shadow-[var(--card-shadow)]">
              <ul className="grid">
                {shownRoots.map((category) => (
                  <Row
                    key={category.id}
                    all={all}
                    category={category}
                    depth={0}
                    query={query}
                    collapsed={collapsed}
                    onToggle={toggle}
                    onMove={move}
                    canEdit={canEdit}
                    canDelete={canDelete}
                  />
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </>
  );
}
