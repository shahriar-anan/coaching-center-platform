"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { formatMoney } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import {
  useDeleteSet,
  useSaveSet,
  useSetState,
  useStaffBooks,
  useStaffSet,
  type SetInput,
} from "@/lib/api/shop/admin-catalog";
import type { StaffSet } from "@/lib/api/shop/types";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { PageHeader } from "@/components/ui/page-header";
import { Pill, type PillTone } from "@/components/ui/pill";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { useShopCan } from "./shop-can";
import { StaffCover } from "./staff-file";

type SetForm = {
  titleEn: string;
  titleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  price: string;
  bookIds: string[];
};

const EMPTY_FILTER = { q: "", category: "", status: "" as const, stock: "" as const, sale: false, page: 0 };

const STATUS_TONE: Record<StaffSet["status"], PillTone> = { DRAFT: "muted", PUBLISHED: "ok", HIDDEN: "warn" };

function formFrom(set: StaffSet | null): SetForm {
  if (!set) {
    return { titleEn: "", titleBn: "", descriptionEn: "", descriptionBn: "", price: "", bookIds: [] };
  }
  return {
    titleEn: set.titleEn,
    titleBn: set.titleBn,
    descriptionEn: set.descriptionEn ?? "",
    descriptionBn: set.descriptionBn ?? "",
    price: String(set.price),
    bookIds: [...set.bookIds],
  };
}

/** A set: its names and description, its books in order, and the set price against the sum of the list prices. */
export function SetEditor({ id }: { id: string }) {
  const { t } = useLocale();
  const isNew = id === "new";
  const set = useStaffSet(isNew ? undefined : id);
  if (!isNew && set.isPending) {
    return <Skeleton variant="card" count={2} />;
  }
  if (!isNew && set.isError) {
    return <ErrorState error={set.error} onRetry={() => void set.refetch()} />;
  }
  return (
    <div className="grid gap-6">
      <SetEditorView key={isNew ? "new" : id} set={isNew ? null : (set.data ?? null)} title={t("shopCatalogAdmin.sets.add")} />
    </div>
  );
}

function SetEditorView({ set, title }: { set: StaffSet | null; title: string }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const can = useShopCan();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const save = useSaveSet();
  const state = useSetState();
  const remove = useDeleteSet();
  const [saved, setSaved] = useState<SetForm>(() => formFrom(set));
  const [form, setForm] = useState<SetForm>(saved);
  const [submitted, setSubmitted] = useState(false);
  const [search, setSearch] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const catalogue = useStaffBooks(EMPTY_FILTER);
  const pool = useStaffBooks({ ...EMPTY_FILTER, q: search.trim() });

  // Books the editor knows the list price of: the first page, the search results, and the books the set already has.
  const known = new Map<string, { title: string; coverUrl?: string | null; listPrice?: number }>();
  for (const book of set?.books ?? []) known.set(book.id, { title: book.title, coverUrl: book.coverUrl });
  for (const book of [...(catalogue.data?.items ?? []), ...(pool.data?.items ?? [])]) {
    known.set(book.id, { title: book.title, coverUrl: book.coverUrl, listPrice: book.listPrice });
  }

  const unchanged = JSON.stringify(form.bookIds) === JSON.stringify(saved.bookIds);
  const priceOf = form.bookIds.map((bookId) => known.get(bookId)?.listPrice);
  const listTotal: number | null = unchanged && set ? set.listTotal : priceOf.every((value) => value != null) ? priceOf.reduce<number>((sum, value) => sum + (value ?? 0), 0) : null;
  const priceValue = form.price.trim() === "" ? null : Number(form.price);
  const saving = listTotal != null && priceValue != null && Number.isFinite(priceValue) && priceValue < listTotal ? listTotal - priceValue : null;
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const busy = save.isPending || state.isPending || remove.isPending;

  const errors: Partial<Record<keyof SetForm, string>> = {};
  if (!form.titleEn.trim()) errors.titleEn = t("shopCatalogAdmin.common.required");
  if (!form.titleBn.trim()) errors.titleBn = t("shopCatalogAdmin.common.required");
  if (form.price.trim() === "" || priceValue == null || !Number.isFinite(priceValue)) errors.price = t("shopCatalogAdmin.editor.invalid.required");
  else if (priceValue < 0) errors.price = t("shopCatalogAdmin.editor.invalid.negative");
  if (form.bookIds.length < 2) errors.bookIds = t("shopCatalogAdmin.sets.needTwo");
  const shown = submitted ? errors : {};

  function setField<K extends keyof SetForm>(key: K, value: SetForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function move(index: number, step: -1 | 1) {
    const target = index + step;
    if (target < 0 || target >= form.bookIds.length) return;
    const next = [...form.bookIds];
    [next[index], next[target]] = [next[target], next[index]];
    setField("bookIds", next);
  }

  function add(bookId: string) {
    if (!form.bookIds.includes(bookId)) setField("bookIds", [...form.bookIds, bookId]);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length > 0) {
      toast({ title: t("shopCatalogAdmin.common.checkFields"), tone: "danger" });
      return;
    }
    const input: SetInput = {
      titleEn: form.titleEn.trim(),
      titleBn: form.titleBn.trim(),
      descriptionEn: form.descriptionEn.trim() || null,
      descriptionBn: form.descriptionBn.trim() || null,
      price: Number(form.price),
      bookIds: form.bookIds,
    };
    try {
      const made = await save.mutateAsync({ id: set?.id, set: input });
      setSaved(form);
      setSubmitted(false);
      if (!set) {
        toast({ title: t("shopCatalogAdmin.sets.created"), tone: "ok" });
        router.replace(`/staff/bookstore/sets/${made.id}`);
      } else {
        toast({ title: t("shopCatalogAdmin.common.saved"), tone: "ok" });
      }
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  async function publish(action: "publish" | "hide") {
    if (!set) return;
    try {
      await state.mutateAsync({ id: set.id, action });
      toast({ title: t(action === "publish" ? "shopCatalogAdmin.common.publish" : "shopCatalogAdmin.common.hide"), tone: "ok" });
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  const titleText = set ? form.titleEn.trim() || title : title;

  return (
    <>
      <PageHeader
        title={titleText}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopCatalogAdmin.sets.title"), href: "/staff/bookstore/sets" },
          { label: titleText },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            {set ? <Pill tone={STATUS_TONE[set.status]}>{set.status === "PUBLISHED" ? t("shopCatalogAdmin.books.statusPublished") : set.status === "HIDDEN" ? t("shopCatalogAdmin.books.statusHidden") : t("shopCatalogAdmin.books.statusDraft")}</Pill> : null}
            {can.edit ? (
              <Button type="submit" form="set-form" loading={save.isPending} disabled={!dirty && set !== null}>
                {t("shopCatalogAdmin.common.save")}
              </Button>
            ) : null}
          </div>
        }
      />

      <form id="set-form" className="grid gap-6" onSubmit={submit} noValidate>
        <section className="grid gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("shopCatalogAdmin.sets.titleEn")} required error={shown.titleEn}>
              <TextInput value={form.titleEn} onChange={(event) => setField("titleEn", event.target.value)} invalid={Boolean(shown.titleEn)} />
            </Field>
            <Field label={t("shopCatalogAdmin.sets.titleBn")} required error={shown.titleBn}>
              <TextInput value={form.titleBn} onChange={(event) => setField("titleBn", event.target.value)} invalid={Boolean(shown.titleBn)} />
            </Field>
            <Field label={t("shopCatalogAdmin.sets.descEn")}>
              <Textarea rows={3} value={form.descriptionEn} onChange={(event) => setField("descriptionEn", event.target.value)} />
            </Field>
            <Field label={t("shopCatalogAdmin.sets.descBn")}>
              <Textarea rows={3} value={form.descriptionBn} onChange={(event) => setField("descriptionBn", event.target.value)} />
            </Field>
          </div>
        </section>

        <section className="grid gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
          <h2 className="text-card-title font-extrabold text-text">{t("shopCatalogAdmin.sets.picked")}</h2>
          {form.bookIds.length === 0 ? <p className="text-meta text-muted">{t("shopCatalogAdmin.sets.noBooks")}</p> : null}
          {shown.bookIds ? <p className="text-meta text-danger">{shown.bookIds}</p> : null}
          <ol className="grid gap-2">
            {form.bookIds.map((bookId, index) => {
              const book = known.get(bookId);
              return (
                <li key={bookId} className="flex items-center gap-3 rounded-control border border-border bg-bg p-2">
                  <span className="block w-10 shrink-0">
                    <StaffCover path={book?.coverUrl} title={book?.title ?? bookId} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-label font-semibold">{book?.title ?? bookId}</span>
                  <span className="text-meta tabular-nums text-muted">{formatMoney(book?.listPrice ?? null, locale) ?? ""}</span>
                  <Button size="sm" variant="ghost" aria-label={t("shopCatalogAdmin.common.moveUp")} disabled={index === 0} onClick={() => move(index, -1)}>
                    <ArrowUp aria-hidden="true" className="size-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t("shopCatalogAdmin.common.moveDown")}
                    disabled={index === form.bookIds.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown aria-hidden="true" className="size-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t("shopCatalogAdmin.common.delete")}
                    onClick={() => setField("bookIds", form.bookIds.filter((item) => item !== bookId))}
                  >
                    <X aria-hidden="true" className="size-4" />
                  </Button>
                </li>
              );
            })}
          </ol>

          <Field label={t("shopCatalogAdmin.sets.bookSearch")}>
            <SearchInput value={search} onChange={setSearch} placeholder={t("shopCatalogAdmin.sets.bookSearch")} />
          </Field>
          <ul className="grid gap-2">
            {(pool.data?.items ?? [])
              .filter((book) => !form.bookIds.includes(book.id))
              .map((book) => (
                <li key={book.id} className="flex items-center gap-3 rounded-control border border-border px-2 py-2">
                  <span className="block w-10 shrink-0">
                    <StaffCover path={book.coverUrl} title={book.title} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-label">{book.title}</span>
                  <span className="text-meta tabular-nums text-muted">{formatMoney(book.listPrice, locale)}</span>
                  <Button size="sm" variant="secondary" onClick={() => add(book.id)}>
                    {t("shopCatalogAdmin.editor.writerAdd")}
                  </Button>
                </li>
              ))}
          </ul>
        </section>

        <section className="grid gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("shopCatalogAdmin.sets.price")} required error={shown.price}>
              <NumberInput
                min={0}
                value={form.price}
                onChange={(event) => setField("price", event.target.value)}
                invalid={Boolean(shown.price)}
                disabled={set?.status === "PUBLISHED" && !can.money}
              />
            </Field>
            <div className="grid content-start gap-1 text-label">
              {listTotal != null ? (
                <>
                  <p className="tabular-nums">{t("shopCatalogAdmin.sets.listTotal", { amount: formatMoney(listTotal, locale) ?? "" })}</p>
                  {saving != null ? (
                    <p className="text-ok-text">{t("shopCatalogAdmin.sets.saving", { amount: formatMoney(saving, locale) ?? "" })}</p>
                  ) : null}
                </>
              ) : (
                <p className="text-muted">{t("shopCatalogAdmin.sets.unknownTotal")}</p>
              )}
            </div>
          </div>
        </section>
      </form>

      {set && can.publish ? (
        <div className="flex flex-wrap gap-2">
          {set.status !== "PUBLISHED" ? (
            <Button variant="secondary" disabled={busy || dirty} onClick={() => void publish("publish")}>
              {t("shopCatalogAdmin.common.publish")}
            </Button>
          ) : (
            <Button variant="secondary" disabled={busy} onClick={() => void publish("hide")}>
              {t("shopCatalogAdmin.common.hide")}
            </Button>
          )}
        </div>
      ) : null}
      {set && can.delete ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="danger" disabled={busy} onClick={() => setConfirmDelete(true)}>
            {t("shopCatalogAdmin.common.delete")}
          </Button>
        </div>
      ) : null}

      {confirmDelete && set ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirmDelete(false);
          }}
          title={t("shopCatalogAdmin.common.delete")}
          body={t("shopCatalogAdmin.sets.deleteBody")}
          confirmLabel={t("shopCatalogAdmin.common.delete")}
          tone="danger"
          onConfirm={async () => {
            try {
              await remove.mutateAsync(set.id);
              toast({ title: t("shopCatalogAdmin.sets.deleted"), tone: "ok" });
              router.replace("/staff/bookstore/sets");
            } catch (error) {
              throw new Error(errorText(error));
            }
          }}
        />
      ) : null}
    </>
  );
}
