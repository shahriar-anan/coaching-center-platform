"use client";

import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import {
  useDeleteTaxonomy,
  useOrderTaxonomy,
  useSaveTaxonomy,
  useStaffTaxonomy,
  type TaxonomyKind,
} from "@/lib/api/shop/admin-catalog";
import type { StaffCategory } from "@/lib/api/shop/types";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { PageHeader } from "@/components/ui/page-header";
import { Table, type Column } from "@/components/ui/table";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { useShopCan } from "./shop-can";

/**
 * A bilingual list (categories and "Useful for" tags): add, edit, move up and down with buttons, and delete for the Master Admin.
 * A delete the server refuses (books still use it) shows the refusal in the dialog.
 */
export function TaxonomyPage({ kind }: { kind: TaxonomyKind }) {
  const { t, locale } = useLocale();
  const can = useShopCan();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const rows = useStaffTaxonomy(kind);
  const order = useOrderTaxonomy();
  const remove = useDeleteTaxonomy();
  const [editing, setEditing] = useState<StaffCategory | "new" | null>(null);
  const [deleting, setDeleting] = useState<StaffCategory | null>(null);

  const copy = (key: string, params?: Record<string, string | number>) => t(`shopCatalogAdmin.${kind}.${key}`, params);
  const list = rows.data ?? [];

  async function move(index: number, step: -1 | 1) {
    const target = index + step;
    if (target < 0 || target >= list.length) return;
    const ids = list.map((row) => row.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    try {
      await order.mutateAsync({ kind, ids });
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  const columns: Column<StaffCategory>[] = [
    {
      key: "order",
      header: t("shopCatalogAdmin.taxonomy.colOrder"),
      width: "w-24",
      cell: (row) => {
        const index = list.findIndex((item) => item.id === row.id);
        return (
          <span className="flex gap-1">
            <IconButton
              label={t("shopCatalogAdmin.common.moveUp")}
              icon={<ArrowUp aria-hidden="true" className="size-4" />}
              disabled={!can.edit || index <= 0 || order.isPending}
              onClick={() => void move(index, -1)}
            />
            <IconButton
              label={t("shopCatalogAdmin.common.moveDown")}
              icon={<ArrowDown aria-hidden="true" className="size-4" />}
              disabled={!can.edit || index < 0 || index >= list.length - 1 || order.isPending}
              onClick={() => void move(index, 1)}
            />
          </span>
        );
      },
    },
    { key: "en", header: t("shopCatalogAdmin.taxonomy.colEn"), cell: (row) => <span className="font-semibold">{row.titleEn}</span> },
    { key: "bn", header: t("shopCatalogAdmin.taxonomy.colBn"), cell: (row) => row.titleBn },
    {
      key: "books",
      header: t("shopCatalogAdmin.taxonomy.colBooks"),
      width: "w-24",
      align: "end",
      cell: (row) => <span className="tabular-nums">{formatNumber(row.books, locale)}</span>,
    },
    {
      key: "actions",
      header: <span className="sr-only">{t("shopCatalogAdmin.common.edit")}</span>,
      width: "w-44",
      align: "end",
      cell: (row) => (
        <span className="inline-flex gap-1">
          {can.edit ? (
            <Button size="sm" variant="ghost" onClick={() => setEditing(row)}>
              {t("shopCatalogAdmin.common.edit")}
            </Button>
          ) : null}
          {can.publish ? (
            <Button size="sm" variant="danger" onClick={() => setDeleting(row)}>
              {t("shopCatalogAdmin.common.delete")}
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={copy("title")}
        breadcrumbs={[{ label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" }, { label: copy("title") }]}
        actions={
          can.edit ? (
            <Button onClick={() => setEditing("new")}>{t("shopCatalogAdmin.common.add")}</Button>
          ) : null
        }
      />
      <p className="text-body text-muted">{copy("lead")}</p>
      {!can.publish ? <p className="text-meta text-muted">{t("shopCatalogAdmin.common.deleteOnly")}</p> : null}

      {rows.isError ? (
        <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />
      ) : (
        <Table
          columns={columns}
          rows={list}
          rowKey={(row) => row.id}
          loading={rows.isPending}
          empty={<EmptyState title={copy("empty")} />}
        />
      )}

      {editing !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          title={copy("editTitle")}
        >
          <TitleForm
            kind={kind}
            row={editing === "new" ? null : editing}
            onDone={() => setEditing(null)}
            onCancel={() => setEditing(null)}
          />
        </Dialog>
      ) : null}

      {deleting ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDeleting(null);
          }}
          title={copy("deleteTitle", { title: deleting.titleEn })}
          body={copy("deleteBody")}
          confirmLabel={t("shopCatalogAdmin.common.delete")}
          tone="danger"
          onConfirm={async () => {
            try {
              await remove.mutateAsync({ kind, id: deleting.id });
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

/** The add and edit form. It lives inside the dialog, so each opening starts with fresh fields. */
function TitleForm({
  kind,
  row,
  onDone,
  onCancel,
}: {
  kind: TaxonomyKind;
  row: StaffCategory | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { t } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const save = useSaveTaxonomy();
  const [titleEn, setTitleEn] = useState(row?.titleEn ?? "");
  const [titleBn, setTitleBn] = useState(row?.titleBn ?? "");
  const [errors, setErrors] = useState<{ en?: string; bn?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next = {
      en: titleEn.trim() ? undefined : t("shopCatalogAdmin.common.required"),
      bn: titleBn.trim() ? undefined : t("shopCatalogAdmin.common.required"),
    };
    setErrors(next);
    if (next.en || next.bn) return;
    setFailure(null);
    try {
      await save.mutateAsync({ kind, id: row?.id, titleEn: titleEn.trim(), titleBn: titleBn.trim() });
      toast({ title: t("shopCatalogAdmin.common.saved"), tone: "ok" });
      onDone();
    } catch (error) {
      setFailure(errorText(error));
    }
  }

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <Field label={t("shopCatalogAdmin.taxonomy.titleEn")} required error={errors.en}>
        <TextInput value={titleEn} onChange={(event) => setTitleEn(event.target.value)} invalid={Boolean(errors.en)} />
      </Field>
      <Field label={t("shopCatalogAdmin.taxonomy.titleBn")} required error={errors.bn}>
        <TextInput value={titleBn} onChange={(event) => setTitleBn(event.target.value)} invalid={Boolean(errors.bn)} />
      </Field>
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
