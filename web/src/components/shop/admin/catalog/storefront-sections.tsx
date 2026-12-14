"use client";

import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { useShopErrorText } from "@/lib/api/shop/client";
import {
  useDeleteSection,
  useOrderSections,
  useSaveSection,
  useStaffSections,
  useStaffTaxonomy,
  type SectionInput,
} from "@/lib/api/shop/admin-catalog";
import type { SectionKind, StaffSection } from "@/lib/api/shop/types";
import { titleOf } from "@/components/shop/kit/shop-text";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { Pill } from "@/components/ui/pill";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, type Column } from "@/components/ui/table";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { useShopCan, type ShopCan } from "./shop-can";
import { BookPicks } from "./book-picks";

const KINDS: SectionKind[] = ["MANUAL", "NEW", "BEST", "SALE", "OWN", "CATEGORY", "TAG", "SETS"];

/** The home's sections: order with buttons, the kind, the dates and whether the shop shows it. Edit-only staff save a new one hidden. */
export function SectionsPanel() {
  const { t } = useLocale();
  const can = useShopCan();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const sections = useStaffSections();
  const order = useOrderSections();
  const remove = useDeleteSection();
  const [editing, setEditing] = useState<StaffSection | "new" | null>(null);
  const [deleting, setDeleting] = useState<StaffSection | null>(null);
  const list = sections.data ?? [];

  async function move(index: number, step: -1 | 1) {
    const target = index + step;
    if (target < 0 || target >= list.length) return;
    const ids = list.map((row) => row.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    try {
      await order.mutateAsync(ids);
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  const columns: Column<StaffSection>[] = [
    {
      key: "order",
      header: t("shopCatalogAdmin.storefront.colOrder"),
      width: "w-24",
      cell: (row) => {
        const index = list.findIndex((item) => item.id === row.id);
        return (
          <span className="flex gap-1">
            <Button size="sm" variant="ghost" aria-label={t("shopCatalogAdmin.common.moveUp")} disabled={!can.edit || index <= 0 || order.isPending} onClick={() => void move(index, -1)}>
              <ArrowUp aria-hidden="true" className="size-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("shopCatalogAdmin.common.moveDown")}
              disabled={!can.edit || index < 0 || index >= list.length - 1 || order.isPending}
              onClick={() => void move(index, 1)}
            >
              <ArrowDown aria-hidden="true" className="size-4" />
            </Button>
          </span>
        );
      },
    },
    {
      key: "title",
      header: t("shopCatalogAdmin.storefront.colSection"),
      cell: (row) => (
        <span className="grid gap-0.5">
          <span className="font-semibold">{row.titleEn}</span>
          <span className="text-meta text-muted">{row.titleBn}</span>
        </span>
      ),
    },
    {
      key: "kind",
      header: t("shopCatalogAdmin.storefront.colKind"),
      mobileHidden: true,
      cell: (row) => t(`shopCatalogAdmin.storefront.kind.${row.kind}`),
    },
    {
      key: "dates",
      header: t("shopCatalogAdmin.storefront.colDates"),
      mobileHidden: true,
      nowrap: true,
      cell: (row) => (row.startsAt || row.endsAt ? `${row.startsAt ?? "…"} – ${row.endsAt ?? "…"}` : "—"),
    },
    {
      key: "shown",
      header: t("shopCatalogAdmin.storefront.colShown"),
      cell: (row) => (
        <span className="grid gap-1">
          <Pill tone={row.visible ? "ok" : "warn"}>{t(row.visible ? "shopCatalogAdmin.storefront.shown" : "shopCatalogAdmin.storefront.hidden")}</Pill>
          {!row.visible && !can.publish ? <span className="text-meta text-muted">{t("shopCatalogAdmin.storefront.waiting")}</span> : null}
        </span>
      ),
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
    <section aria-labelledby="sections-title" className="grid gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sections-title" className="text-card-title font-extrabold text-text">
          {t("shopCatalogAdmin.storefront.sectionsTitle")}
        </h2>
        {can.edit ? <Button size="sm" onClick={() => setEditing("new")}>{t("shopCatalogAdmin.storefront.sectionAdd")}</Button> : null}
      </div>
      {sections.isError ? (
        <ErrorState error={sections.error} onRetry={() => void sections.refetch()} />
      ) : (
        <Table columns={columns} rows={list} rowKey={(row) => row.id} loading={sections.isPending} empty={<EmptyState title={t("shopCatalogAdmin.storefront.sectionEmpty")} />} />
      )}

      {editing !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          title={t(editing === "new" ? "shopCatalogAdmin.storefront.sectionNew" : "shopCatalogAdmin.storefront.sectionEdit")}
        >
          <SectionForm section={editing === "new" ? null : editing} can={can} onDone={() => setEditing(null)} onCancel={() => setEditing(null)} />
        </Dialog>
      ) : null}

      {deleting ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDeleting(null);
          }}
          title={t("shopCatalogAdmin.common.delete")}
          body={t("shopCatalogAdmin.storefront.deleteSectionBody")}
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
    </section>
  );
}

type SectionFormState = {
  kind: SectionKind;
  titleEn: string;
  titleBn: string;
  targetId: string;
  bookIds: string[];
  maxItems: string;
  visible: boolean;
  startsAt: string;
  endsAt: string;
};

function formOf(section: StaffSection | null): SectionFormState {
  return {
    kind: section?.kind ?? "NEW",
    titleEn: section?.titleEn ?? "",
    titleBn: section?.titleBn ?? "",
    targetId: section?.targetId ?? "",
    bookIds: section ? [...section.bookIds] : [],
    maxItems: String(section?.maxItems ?? 10),
    visible: section?.visible ?? false,
    startsAt: section?.startsAt ?? "",
    endsAt: section?.endsAt ?? "",
  };
}

/** One section. The shown switch is the Master Admin's: an edit-only user keeps the saved state (a new section is hidden). */
function SectionForm({
  section,
  can,
  onDone,
  onCancel,
}: {
  section: StaffSection | null;
  can: ShopCan;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const save = useSaveSection();
  const categories = useStaffTaxonomy("categories");
  const tags = useStaffTaxonomy("tags");
  const [form, setForm] = useState<SectionFormState>(() => formOf(section));
  const [submitted, setSubmitted] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  function setField<K extends keyof SectionFormState>(key: K, value: SectionFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const max = Number(form.maxItems);
  const errors: Partial<Record<keyof SectionFormState, string>> = {};
  if (!form.titleEn.trim()) errors.titleEn = t("shopCatalogAdmin.common.required");
  if (!form.titleBn.trim()) errors.titleBn = t("shopCatalogAdmin.common.required");
  if (!Number.isInteger(max) || max < 1) errors.maxItems = t("shopCatalogAdmin.editor.invalid.wholeNumber");
  if (form.startsAt && form.endsAt && form.endsAt < form.startsAt) errors.endsAt = t("shopCatalogAdmin.editor.invalid.datesOrder");
  if ((form.kind === "CATEGORY" || form.kind === "TAG") && !form.targetId) errors.targetId = t("shopErrors.sectionNeedsTarget");
  if (form.kind === "MANUAL" && form.bookIds.length === 0) errors.bookIds = t("shopErrors.sectionNeedsBooks");
  const shown = submitted ? errors : {};

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setFailure(null);
    if (Object.keys(errors).length > 0) return;
    const input: SectionInput = {
      kind: form.kind,
      titleEn: form.titleEn.trim(),
      titleBn: form.titleBn.trim(),
      targetId: form.kind === "CATEGORY" || form.kind === "TAG" ? form.targetId || null : null,
      bookIds: form.kind === "MANUAL" ? form.bookIds : [],
      maxItems: max,
      visible: can.publish ? form.visible : Boolean(section?.visible),
      startsAt: form.startsAt || null,
      endsAt: form.endsAt || null,
    };
    try {
      await save.mutateAsync({ id: section?.id, section: input });
      toast({ title: t("shopCatalogAdmin.storefront.saved"), tone: "ok" });
      onDone();
    } catch (error) {
      setFailure(errorText(error));
    }
  }

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <Field label={t("shopCatalogAdmin.storefront.colKind")} required>
        <Select value={form.kind} onChange={(event) => setField("kind", event.target.value as SectionKind)}>
          {KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(`shopCatalogAdmin.storefront.kind.${kind}`)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("shopCatalogAdmin.taxonomy.titleEn")} required error={shown.titleEn}>
        <TextInput value={form.titleEn} onChange={(event) => setField("titleEn", event.target.value)} invalid={Boolean(shown.titleEn)} />
      </Field>
      <Field label={t("shopCatalogAdmin.taxonomy.titleBn")} required error={shown.titleBn}>
        <TextInput value={form.titleBn} onChange={(event) => setField("titleBn", event.target.value)} invalid={Boolean(shown.titleBn)} />
      </Field>
      {form.kind === "CATEGORY" || form.kind === "TAG" ? (
        <Field label={t("shopCatalogAdmin.storefront.target")} error={shown.targetId}>
          <Select value={form.targetId} onChange={(event) => setField("targetId", event.target.value)} invalid={Boolean(shown.targetId)}>
            <option value="">{t("shopCatalogAdmin.storefront.targetPick")}</option>
            {(form.kind === "CATEGORY" ? categories.data ?? [] : tags.data ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {titleOf(item, locale)}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {form.kind === "MANUAL" ? (
        <div className="grid gap-2">
          <p className="text-label font-semibold">{t("shopCatalogAdmin.storefront.pickBooks")}</p>
          {shown.bookIds ? <p className="text-meta text-danger">{shown.bookIds}</p> : null}
          <BookPicks value={form.bookIds} onChange={(ids) => setField("bookIds", ids)} />
        </div>
      ) : null}
      <Field label={t("shopCatalogAdmin.storefront.maxItems")} error={shown.maxItems}>
        <NumberInput min={1} step={1} value={form.maxItems} onChange={(event) => setField("maxItems", event.target.value)} invalid={Boolean(shown.maxItems)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("shopCatalogAdmin.storefront.dateFrom")}>
          <TextInput type="date" value={form.startsAt} onChange={(event) => setField("startsAt", event.target.value)} />
        </Field>
        <Field label={t("shopCatalogAdmin.storefront.dateTo")} error={shown.endsAt}>
          <TextInput type="date" value={form.endsAt} onChange={(event) => setField("endsAt", event.target.value)} invalid={Boolean(shown.endsAt)} />
        </Field>
      </div>
      <div className="grid gap-1">
        <Switch
          checked={form.visible}
          onCheckedChange={(visible) => setField("visible", visible)}
          label={t("shopCatalogAdmin.storefront.show")}
          disabled={!can.publish}
          showLabel
        />
        {!can.publish && !form.visible ? <p className="text-meta text-muted">{t("shopCatalogAdmin.storefront.waiting")}</p> : null}
      </div>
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
