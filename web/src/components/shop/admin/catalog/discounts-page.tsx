"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale } from "@/i18n/locale-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import {
  useDeleteDiscount,
  useSaveDiscount,
  useShopSettingsRead,
  useStaffDiscounts,
  useStaffTaxonomy,
  useStaffWriters,
  type DiscountInput,
} from "@/lib/api/shop/admin-catalog";
import type { Discount, DiscountScope } from "@/lib/api/shop/types";
import { titleOf } from "@/components/shop/kit/shop-text";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, type Column } from "@/components/ui/table";
import { TextInput } from "@/components/ui/text-input";
import { NumberInput } from "@/components/ui/number-input";
import { useToast } from "@/components/ui/toast";
import { BookPicks } from "./book-picks";
import { dhakaDay, numberOrNull } from "./book-form";
import { useShopCan } from "./shop-can";

const SCOPES: DiscountScope[] = ["ALL", "CATEGORY", "TAG", "WRITER", "BOOKS"];

/**
 * Campaigns that take an amount off the list price of the books they cover, while their dates hold. Only the Master Admin changes
 * them; the System Admin sees the list. A campaign on picked books is the bulk sale for those books. The student price switch is
 * kept in settings and only linked here.
 */
export function DiscountsPage() {
  const { t, locale } = useLocale();
  const can = useShopCan();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const list = useStaffDiscounts();
  const categories = useStaffTaxonomy("categories");
  const tags = useStaffTaxonomy("tags");
  const writers = useStaffWriters("");
  const remove = useDeleteDiscount();
  const [editing, setEditing] = useState<Discount | "new" | null>(null);
  const [deleting, setDeleting] = useState<Discount | null>(null);
  const rows = list.data ?? [];

  /** The name of the category, tag or writer a campaign targets, when it is loaded. */
  function targetName(row: Discount): string | null {
    if (!row.targetId) return null;
    if (row.scope === "CATEGORY") {
      const found = categories.data?.find((item) => item.id === row.targetId);
      return found ? titleOf(found, locale) : null;
    }
    if (row.scope === "TAG") {
      const found = tags.data?.find((item) => item.id === row.targetId);
      return found ? titleOf(found, locale) : null;
    }
    if (row.scope === "WRITER") {
      const found = writers.data?.find((item) => item.id === row.targetId);
      return found ? (locale === "bn" ? found.nameBn : found.nameEn) : null;
    }
    return null;
  }

  function coversText(row: Discount): string {
    const label = {
      ALL: t("shopCatalogAdmin.discounts.coversAll"),
      CATEGORY: t("shopCatalogAdmin.discounts.coversCategory"),
      TAG: t("shopCatalogAdmin.discounts.coversTag"),
      WRITER: t("shopCatalogAdmin.discounts.coversWriter"),
      BOOKS: t("shopCatalogAdmin.discounts.coversBooks"),
    }[row.scope];
    const name = targetName(row);
    return name ? `${label}: ${name}` : label;
  }

  function offText(row: Discount): string {
    if (row.kind === "PERCENT") return `${formatNumber(row.value, locale)}%`;
    return formatMoney(row.value, locale) ?? formatNumber(row.value, locale);
  }

  function runsText(row: Discount): string {
    if (!row.startsAt && !row.endsAt) return "—";
    const from = row.startsAt ? formatDate(row.startsAt, locale) : "—";
    const until = row.endsAt ? formatDate(row.endsAt, locale) : "—";
    return `${from} – ${until}`;
  }

  const columns: Column<Discount>[] = [
    { key: "title", header: t("shopCatalogAdmin.discounts.colTitle"), cell: (row) => <span className="font-semibold">{row.title}</span> },
    { key: "off", header: t("shopCatalogAdmin.discounts.colOff"), width: "w-28", cell: (row) => <span className="tabular-nums">{offText(row)}</span> },
    { key: "covers", header: t("shopCatalogAdmin.discounts.colCovers"), cell: (row) => coversText(row) },
    { key: "runs", header: t("shopCatalogAdmin.discounts.colRuns"), cell: (row) => <span className="tabular-nums">{runsText(row)}</span> },
    {
      key: "books",
      header: t("shopCatalogAdmin.discounts.colBooks"),
      width: "w-24",
      align: "end",
      cell: (row) => <span className="tabular-nums">{formatNumber(row.books, locale)}</span>,
    },
    {
      key: "status",
      header: t("shopCatalogAdmin.discounts.colStatus"),
      width: "w-24",
      cell: (row) => <Pill tone={row.active ? "ok" : "muted"}>{t(row.active ? "shopCatalogAdmin.discounts.on" : "shopCatalogAdmin.discounts.off")}</Pill>,
    },
    {
      key: "actions",
      header: <span className="sr-only">{t("shopCatalogAdmin.common.edit")}</span>,
      width: "w-44",
      align: "end",
      cell: (row) =>
        can.money ? (
          <span className="inline-flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setEditing(row)}>
              {t("shopCatalogAdmin.common.edit")}
            </Button>
            {can.delete ? (
              <Button size="sm" variant="danger" onClick={() => setDeleting(row)}>
                {t("shopCatalogAdmin.common.delete")}
              </Button>
            ) : null}
          </span>
        ) : null,
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("shopCatalogAdmin.discounts.title")}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopCatalogAdmin.discounts.title") },
        ]}
        actions={can.money ? <Button onClick={() => setEditing("new")}>{t("shopCatalogAdmin.discounts.add")}</Button> : null}
      />
      <p className="text-body text-muted">{t("shopCatalogAdmin.discounts.lead")}</p>
      {can.money ? null : <p className="text-meta text-muted">{t("shopCatalogAdmin.common.readOnly")}</p>}

      <StudentPriceNote />

      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <Table
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          loading={list.isPending}
          empty={<EmptyState title={t("shopCatalogAdmin.discounts.empty")} />}
        />
      )}

      {editing !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          title={t(editing === "new" ? "shopCatalogAdmin.discounts.newTitle" : "shopCatalogAdmin.discounts.editTitle")}
        >
          <DiscountForm row={editing === "new" ? null : editing} onDone={() => setEditing(null)} onCancel={() => setEditing(null)} />
        </Dialog>
      ) : null}

      {deleting ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDeleting(null);
          }}
          title={t("shopCatalogAdmin.discounts.deleteTitle", { title: deleting.title })}
          body={t("shopCatalogAdmin.discounts.deleteBody")}
          confirmLabel={t("shopCatalogAdmin.common.delete")}
          tone="danger"
          onConfirm={async () => {
            try {
              await remove.mutateAsync(deleting.id);
              toast({ title: t("shopCatalogAdmin.common.deleted"), tone: "ok" });
            } catch (error) {
              throw new Error(errorText(error));
            }
          }}
        />
      ) : null}
    </div>
  );
}

/** The student price is one switch in settings. It is shown here so the discounts page explains what it does with campaigns. */
function StudentPriceNote() {
  const { t } = useLocale();
  const settings = useShopSettingsRead();
  const on = settings.data?.studentPriceEnabled ?? false;
  return (
    <section
      aria-labelledby="student-price-title"
      className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-card p-4"
    >
      <div className="grid gap-1">
        <h2 id="student-price-title" className="text-label font-semibold">
          {t("shopCatalogAdmin.discounts.studentTitle")}
        </h2>
        {settings.isPending ? null : (
          <p className="text-meta text-muted">
            {t(on ? "shopCatalogAdmin.discounts.studentOn" : "shopCatalogAdmin.discounts.studentOff")}
          </p>
        )}
      </div>
      <Link
        href="/staff/bookstore/settings"
        className="inline-flex min-h-11 items-center text-label font-semibold text-text-accent hover:underline"
      >
        {t("shopCatalogAdmin.discounts.studentLink")}
      </Link>
    </section>
  );
}

type DiscountFormState = {
  title: string;
  kind: "PERCENT" | "FIXED";
  value: string;
  scope: DiscountScope;
  targetId: string;
  bookIds: string[];
  startsAt: string;
  endsAt: string;
  active: boolean;
};

function formOf(row: Discount | null): DiscountFormState {
  return {
    title: row?.title ?? "",
    kind: row?.kind ?? "PERCENT",
    value: row ? String(row.value) : "",
    scope: row?.scope ?? "ALL",
    targetId: row?.targetId ?? "",
    bookIds: row?.bookIds ?? [],
    startsAt: dhakaDay(row?.startsAt),
    endsAt: dhakaDay(row?.endsAt),
    active: row ? row.active : true,
  };
}

function DiscountForm({ row, onDone, onCancel }: { row: Discount | null; onDone: () => void; onCancel: () => void }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const save = useSaveDiscount();
  const categories = useStaffTaxonomy("categories");
  const tags = useStaffTaxonomy("tags");
  const writers = useStaffWriters("");
  const [form, setForm] = useState<DiscountFormState>(() => formOf(row));
  const [submitted, setSubmitted] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  function setField<K extends keyof DiscountFormState>(key: K, value: DiscountFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const needsTarget = form.scope === "CATEGORY" || form.scope === "TAG" || form.scope === "WRITER";
  const value = numberOrNull(form.value);
  const errors: Partial<Record<keyof DiscountFormState, string>> = {};
  if (!form.title.trim()) errors.title = t("shopCatalogAdmin.common.required");
  if (!form.value.trim()) {
    errors.value = t("shopCatalogAdmin.common.required");
  } else if (value === null) {
    errors.value = t("shopCatalogAdmin.editor.invalid.number");
  } else if (form.kind === "PERCENT" ? !Number.isInteger(value) || value < 1 || value > 90 : value <= 0) {
    errors.value = t("shopErrors.discountValue");
  }
  if (needsTarget && !form.targetId) errors.targetId = t("shopCatalogAdmin.discounts.needTarget");
  if (form.scope === "BOOKS" && form.bookIds.length === 0) errors.bookIds = t("shopCatalogAdmin.discounts.needBooks");
  if (form.startsAt && form.endsAt && form.endsAt < form.startsAt) errors.endsAt = t("shopCatalogAdmin.editor.invalid.datesOrder");
  const shown = submitted ? errors : {};

  const targets: { id: string; label: string }[] =
    form.scope === "CATEGORY"
      ? (categories.data ?? []).map((item) => ({ id: item.id, label: titleOf(item, locale) }))
      : form.scope === "TAG"
        ? (tags.data ?? []).map((item) => ({ id: item.id, label: titleOf(item, locale) }))
        : (writers.data ?? []).map((item) => ({ id: item.id, label: locale === "bn" ? item.nameBn : item.nameEn }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setFailure(null);
    if (Object.keys(errors).length > 0 || value === null) return;
    const input: DiscountInput = {
      title: form.title.trim(),
      kind: form.kind,
      value,
      scope: form.scope,
      targetId: needsTarget ? form.targetId : null,
      bookIds: form.scope === "BOOKS" ? form.bookIds : [],
      startsAt: form.startsAt || null,
      endsAt: form.endsAt || null,
      active: form.active,
    };
    try {
      await save.mutateAsync({ id: row?.id, discount: input });
      toast({ title: t("shopCatalogAdmin.common.saved"), tone: "ok" });
      onDone();
    } catch (error) {
      setFailure(errorText(error));
    }
  }

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <Field label={t("shopCatalogAdmin.discounts.titleLabel")} required error={shown.title}>
        <TextInput value={form.title} onChange={(event) => setField("title", event.target.value)} invalid={Boolean(shown.title)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("shopCatalogAdmin.discounts.kind")} required>
          <Select value={form.kind} onChange={(event) => setField("kind", event.target.value as "PERCENT" | "FIXED")}>
            <option value="PERCENT">{t("shopCatalogAdmin.discounts.kindPercent")}</option>
            <option value="FIXED">{t("shopCatalogAdmin.discounts.kindFixed")}</option>
          </Select>
        </Field>
        <Field label={t("shopCatalogAdmin.discounts.value")} required hint={t("shopCatalogAdmin.discounts.valueHint")} error={shown.value}>
          <NumberInput
            min={form.kind === "PERCENT" ? 1 : 0}
            max={form.kind === "PERCENT" ? 90 : undefined}
            step={form.kind === "PERCENT" ? 1 : "any"}
            value={form.value}
            onChange={(event) => setField("value", event.target.value)}
            invalid={Boolean(shown.value)}
          />
        </Field>
      </div>
      <Field label={t("shopCatalogAdmin.discounts.covers")} required>
        <Select value={form.scope} onChange={(event) => setField("scope", event.target.value as DiscountScope)}>
          {SCOPES.map((scope) => (
            <option key={scope} value={scope}>
              {t(
                {
                  ALL: "shopCatalogAdmin.discounts.coversAll",
                  CATEGORY: "shopCatalogAdmin.discounts.coversCategory",
                  TAG: "shopCatalogAdmin.discounts.coversTag",
                  WRITER: "shopCatalogAdmin.discounts.coversWriter",
                  BOOKS: "shopCatalogAdmin.discounts.coversBooks",
                }[scope],
              )}
            </option>
          ))}
        </Select>
      </Field>
      {needsTarget ? (
        <Field label={t("shopCatalogAdmin.discounts.target")} error={shown.targetId}>
          <Select value={form.targetId} onChange={(event) => setField("targetId", event.target.value)} invalid={Boolean(shown.targetId)}>
            <option value="">{t("shopCatalogAdmin.discounts.targetPick")}</option>
            {targets.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {form.scope === "BOOKS" ? (
        <div className="grid gap-2">
          <p className="text-label font-semibold">{t("shopCatalogAdmin.discounts.booksPick")}</p>
          {shown.bookIds ? <p className="text-meta text-danger">{shown.bookIds}</p> : null}
          <BookPicks value={form.bookIds} onChange={(ids) => setField("bookIds", ids)} />
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("shopCatalogAdmin.discounts.runsFrom")}>
          <TextInput type="date" value={form.startsAt} onChange={(event) => setField("startsAt", event.target.value)} />
        </Field>
        <Field label={t("shopCatalogAdmin.discounts.runsUntil")} error={shown.endsAt}>
          <TextInput type="date" value={form.endsAt} onChange={(event) => setField("endsAt", event.target.value)} invalid={Boolean(shown.endsAt)} />
        </Field>
      </div>
      <Switch
        checked={form.active}
        onCheckedChange={(active) => setField("active", active)}
        label={t("shopCatalogAdmin.discounts.active")}
        showLabel
      />
      {failure ? (
        <p role="alert" className="text-meta text-danger">
          {failure}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          {t("shopCatalogAdmin.common.cancel")}
        </Button>
        <Button type="submit" loading={save.isPending}>
          {t("shopCatalogAdmin.common.save")}
        </Button>
      </div>
    </form>
  );
}
