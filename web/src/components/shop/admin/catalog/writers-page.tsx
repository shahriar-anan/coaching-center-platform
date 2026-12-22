"use client";

import { useState, type FormEvent } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import { useDeleteWriter, useSaveWriter, useStaffWriters } from "@/lib/api/shop/admin-catalog";
import type { StaffWriter } from "@/lib/api/shop/types";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { Table, type Column } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { useShopCan } from "./shop-can";

/** Writers with search. A writer's names show on the book page; one who has books can't be deleted (the server says so). */
export function ShopWritersPage() {
  const { t, locale } = useLocale();
  const can = useShopCan();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const [search, setSearch] = useState("");
  const writers = useStaffWriters(search.trim());
  const remove = useDeleteWriter();
  const [editing, setEditing] = useState<StaffWriter | "new" | null>(null);
  const [deleting, setDeleting] = useState<StaffWriter | null>(null);
  const list = writers.data ?? [];

  const columns: Column<StaffWriter>[] = [
    { key: "en", header: t("shopCatalogAdmin.writers.colEn"), cell: (row) => <span className="font-semibold">{row.nameEn}</span> },
    { key: "bn", header: t("shopCatalogAdmin.writers.colBn"), cell: (row) => row.nameBn },
    {
      key: "books",
      header: t("shopCatalogAdmin.common.books"),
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
          {can.delete ? (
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
        title={t("shopCatalogAdmin.writers.title")}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopCatalogAdmin.writers.title") },
        ]}
        actions={can.edit ? <Button onClick={() => setEditing("new")}>{t("shopCatalogAdmin.common.add")}</Button> : null}
      />
      <p className="text-body text-muted">{t("shopCatalogAdmin.writers.lead")}</p>
      <SearchInput value={search} onChange={setSearch} placeholder={t("shopCatalogAdmin.writers.search")} />

      {writers.isError ? (
        <ErrorState error={writers.error} onRetry={() => void writers.refetch()} />
      ) : (
        <Table
          columns={columns}
          rows={list}
          rowKey={(row) => row.id}
          loading={writers.isPending}
          empty={<EmptyState title={t("shopCatalogAdmin.writers.empty")} />}
        />
      )}

      {editing !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          title={t("shopCatalogAdmin.writers.editTitle")}
        >
          <WriterForm row={editing === "new" ? null : editing} onDone={() => setEditing(null)} onCancel={() => setEditing(null)} />
        </Dialog>
      ) : null}

      {deleting ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDeleting(null);
          }}
          title={t("shopCatalogAdmin.writers.deleteTitle", { name: deleting.nameEn })}
          body={t("shopCatalogAdmin.writers.deleteBody")}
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

function WriterForm({ row, onDone, onCancel }: { row: StaffWriter | null; onDone: () => void; onCancel: () => void }) {
  const { t } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const save = useSaveWriter();
  const [nameEn, setNameEn] = useState(row?.nameEn ?? "");
  const [nameBn, setNameBn] = useState(row?.nameBn ?? "");
  const [aboutEn, setAboutEn] = useState(row?.aboutEn ?? "");
  const [aboutBn, setAboutBn] = useState(row?.aboutBn ?? "");
  const [errors, setErrors] = useState<{ en?: string; bn?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    // One name is enough: a blank one is stored as the other (CONTRACTS 3.10), so only two blanks are refused.
    const missing = !nameEn.trim() && !nameBn.trim() ? t("shopCatalogAdmin.common.required") : undefined;
    const next = { en: missing, bn: missing };
    setErrors(next);
    if (missing) return;
    setFailure(null);
    try {
      await save.mutateAsync({
        id: row?.id,
        nameEn: nameEn.trim(),
        nameBn: nameBn.trim(),
        aboutEn: aboutEn.trim() || null,
        aboutBn: aboutBn.trim() || null,
      });
      toast({ title: t("shopCatalogAdmin.common.saved"), tone: "ok" });
      onDone();
    } catch (error) {
      setFailure(errorText(error));
    }
  }

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <p className="text-meta text-muted">{t("shopCatalogAdmin.writers.nameHint")}</p>
      <Field label={t("shopCatalogAdmin.writers.nameEn")} error={errors.en}>
        <TextInput value={nameEn} onChange={(event) => setNameEn(event.target.value)} invalid={Boolean(errors.en)} />
      </Field>
      <Field label={t("shopCatalogAdmin.writers.nameBn")} error={errors.bn}>
        <TextInput value={nameBn} onChange={(event) => setNameBn(event.target.value)} invalid={Boolean(errors.bn)} />
      </Field>
      <Field label={t("shopCatalogAdmin.writers.aboutEn")} hint={t("shopCatalogAdmin.writers.aboutHint")}>
        <Textarea rows={3} value={aboutEn} onChange={(event) => setAboutEn(event.target.value)} />
      </Field>
      <Field label={t("shopCatalogAdmin.writers.aboutBn")}>
        <Textarea rows={3} value={aboutBn} onChange={(event) => setAboutBn(event.target.value)} />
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
