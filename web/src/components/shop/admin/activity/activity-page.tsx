"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale } from "@/i18n/locale-context";
import { formatDateTime } from "@/lib/format";
import {
  ACTIVITY_TYPES,
  useActivityStaff,
  useShopActivity,
  type ActivityFilter,
  type ActivityRow,
  type ActivityType,
} from "@/lib/api/shop/admin-activity";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { Table, type Column } from "@/components/ui/table";
import { TextInput } from "@/components/ui/text-input";
import { activityHref, KNOWN_CHANGES, prettify, splitAction } from "./activity-text";

const PAGE_SIZE = 50;

const EMPTY_FILTER: ActivityFilter = { from: "", to: "", staff: "", type: "" };

/**
 * Every bookstore change, newest first: who made it, what kind of item, what changed and which item. The Master Admin only (the route
 * checks the role; the API checks the audit permission).
 */
export function ShopActivityPage() {
  const { t, locale } = useLocale();
  const [filter, setFilter] = useState<ActivityFilter>(EMPTY_FILTER);
  const [page, setPage] = useState(0);
  const list = useShopActivity(filter, page);
  const staff = useActivityStaff();
  const rows = list.data?.items ?? [];
  const totalPages = list.data ? Math.ceil(list.data.total / PAGE_SIZE) : 0;

  /** A filter change starts again from the first page. */
  function change(next: Partial<ActivityFilter>) {
    setFilter((current) => ({ ...current, ...next }));
    setPage(0);
  }

  const columns: Column<ActivityRow>[] = [
    {
      key: "when",
      header: t("shopActivity.col.when"),
      nowrap: true,
      cell: (row) => <span className="tabular-nums">{formatDateTime(row.at, locale)}</span>,
    },
    {
      key: "staff",
      header: t("shopActivity.col.staff"),
      cell: (row) => row.actorName ?? t("shopActivity.unknownStaff"),
    },
    {
      key: "thing",
      header: t("shopActivity.col.thing"),
      cell: (row) => {
        const { thing } = splitAction(row.action);
        return thing ? t(`shopActivity.thing.${thing}`) : "—";
      },
    },
    {
      key: "change",
      header: t("shopActivity.col.change"),
      cell: (row) => {
        const { change: code } = splitAction(row.action);
        return KNOWN_CHANGES.has(code) ? t(`shopActivity.change.${code}`) : prettify(code);
      },
    },
    {
      key: "item",
      header: t("shopActivity.col.item"),
      cell: (row) => {
        if (!row.entityLabel) return "—";
        // A deleted item has no page to open, so its label is shown without a link.
        const href = row.action.endsWith("_DELETED") ? null : activityHref(row.entityType, row.entityId);
        return href ? (
          <Link href={href} className="font-semibold text-text-accent hover:underline">
            {row.entityLabel}
          </Link>
        ) : (
          row.entityLabel
        );
      },
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("shopActivity.title")}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopActivity.title") },
        ]}
      />
      <p className="text-body text-muted">{t("shopActivity.lead")}</p>

      <div className="grid gap-4 rounded-card border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t("shopActivity.from")}>
          <TextInput type="date" value={filter.from ?? ""} onChange={(event) => change({ from: event.target.value })} />
        </Field>
        <Field label={t("shopActivity.to")}>
          <TextInput type="date" value={filter.to ?? ""} onChange={(event) => change({ to: event.target.value })} />
        </Field>
        <Field label={t("shopActivity.staff")}>
          <Select value={filter.staff ?? ""} onChange={(event) => change({ staff: event.target.value })}>
            <option value="">{t("shopActivity.allStaff")}</option>
            {(staff.data ?? []).map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("shopActivity.typeLabel")}>
          <Select value={filter.type ?? ""} onChange={(event) => change({ type: event.target.value as ActivityType | "" })}>
            <option value="">{t("shopActivity.allTypes")}</option>
            {ACTIVITY_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`shopActivity.type.${type}`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <>
          <Table
            columns={columns}
            rows={rows}
            rowKey={(row) => row.id}
            loading={list.isPending}
            empty={<EmptyState title={t("shopActivity.empty")} />}
          />
          <Pagination page={page} totalPages={totalPages} onPage={setPage} />
        </>
      )}
    </div>
  );
}
