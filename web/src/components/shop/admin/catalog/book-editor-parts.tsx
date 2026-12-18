"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { useShopErrorText } from "@/lib/api/shop/client";
import {
  useBookCover,
  useBookImages,
  useBookSample,
  useSaveWriter,
  useStaffTaxonomy,
  useStaffWriters,
} from "@/lib/api/shop/admin-catalog";
import type { Availability, BookCard, StaffBook, StaffWriter } from "@/lib/api/shop/types";
import { BookCard as ShopBookCard } from "@/components/shop/kit/book-card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FileDrop } from "@/components/ui/file-drop";
import { useUploadProgress } from "@/components/ui/upload-progress";
import { Pill, type PillTone } from "@/components/ui/pill";
import { SearchInput } from "@/components/ui/search-input";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { useShopCan, type ShopCan } from "./shop-can";
import { StaffCover, useStaffImageUrl } from "./staff-file";
import { dhakaToday, previewAvailability, previewPrice, type BookForm } from "./book-form";

const MB = 1024 * 1024;

/** Ordered picks of writers, a search to add them, and a short form for a new writer. */
export function WriterPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const all = useStaffWriters("");
  const [search, setSearch] = useState("");
  const found = useStaffWriters(search.trim());
  const create = useSaveWriter();
  const [creating, setCreating] = useState(false);
  const [nameEn, setNameEn] = useState("");
  const [nameBn, setNameBn] = useState("");
  const [failure, setFailure] = useState<string | null>(null);

  const known = all.data ?? [];
  const chosen = value.map((id) => known.find((writer) => writer.id === id)).filter((writer): writer is StaffWriter => Boolean(writer));
  const options = (found.data ?? []).filter((writer) => !value.includes(writer.id));

  function move(index: number, step: -1 | 1) {
    const target = index + step;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  async function createWriter(event: FormEvent) {
    event.preventDefault();
    if (!nameEn.trim() || !nameBn.trim()) {
      setFailure(t("shopCatalogAdmin.editor.invalid.required"));
      return;
    }
    setFailure(null);
    try {
      const made = await create.mutateAsync({ nameEn: nameEn.trim(), nameBn: nameBn.trim(), aboutEn: null, aboutBn: null });
      onChange([...value, made.id]);
      setNameEn("");
      setNameBn("");
      setCreating(false);
      toast({ title: t("shopCatalogAdmin.common.saved"), tone: "ok" });
    } catch (error) {
      setFailure(errorText(error));
    }
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-3">
      <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.writersHint")}</p>
      {chosen.length === 0 ? <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.writerNone")}</p> : null}
      <ol className="grid min-w-0 grid-cols-1 gap-2">
        {chosen.map((writer, index) => (
          <li key={writer.id} className="flex min-w-0 items-center gap-2 rounded-control border border-border bg-bg px-3 py-2">
            <span className="min-w-0 flex-1 truncate text-label font-semibold">{writer.nameEn}</span>
            <span className="text-meta text-muted">{writer.nameBn}</span>
            <Button size="sm" variant="ghost" aria-label={t("shopCatalogAdmin.common.moveUp")} disabled={index === 0} onClick={() => move(index, -1)}>
              <ArrowUp aria-hidden="true" className="size-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("shopCatalogAdmin.common.moveDown")}
              disabled={index === chosen.length - 1}
              onClick={() => move(index, 1)}
            >
              <ArrowDown aria-hidden="true" className="size-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("shopCatalogAdmin.common.delete")}
              onClick={() => onChange(value.filter((id) => id !== writer.id))}
            >
              <X aria-hidden="true" className="size-4" />
            </Button>
          </li>
        ))}
      </ol>

      <Field label={t("shopCatalogAdmin.editor.writerSearch")}>
        <SearchInput value={search} onChange={setSearch} placeholder={t("shopCatalogAdmin.editor.writerSearch")} />
      </Field>
      {options.length > 0 ? (
        <ul className="grid gap-2">
          {options.map((writer) => (
            <li key={writer.id} className="flex items-center gap-2 rounded-control border border-border px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-label">{writer.nameEn}</span>
              <span className="text-meta text-muted">{writer.nameBn}</span>
              <Button size="sm" variant="secondary" onClick={() => onChange([...value, writer.id])}>
                {t("shopCatalogAdmin.editor.writerAdd")}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      {creating ? (
        <form className="grid gap-3 rounded-control border border-border p-3" onSubmit={createWriter} noValidate>
          <Field label={t("shopCatalogAdmin.writers.nameEn")} required>
            <TextInput value={nameEn} onChange={(event) => setNameEn(event.target.value)} />
          </Field>
          <Field label={t("shopCatalogAdmin.writers.nameBn")} required>
            <TextInput value={nameBn} onChange={(event) => setNameBn(event.target.value)} />
          </Field>
          {failure ? (
            <p role="alert" className="text-meta text-danger">
              {failure}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCreating(false)}>
              {t("shopCatalogAdmin.common.cancel")}
            </Button>
            <Button type="submit" loading={create.isPending}>
              {t("shopCatalogAdmin.common.save")}
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="secondary" onClick={() => setCreating(true)}>
          {t("shopCatalogAdmin.editor.writerNew")}
        </Button>
      )}
    </div>
  );
}

/** The "Useful for" tags as checkboxes. */
export function TagChecks({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useLocale();
  const tags = useStaffTaxonomy("tags");
  const list = tags.data ?? [];
  if (list.length === 0) {
    return <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.tagsNone")}</p>;
  }
  return (
    <fieldset className="grid gap-1 sm:grid-cols-2">
      <legend className="sr-only">{t("shopCatalogAdmin.editor.tags")}</legend>
      {list.map((tag) => (
        <label key={tag.id} className="flex min-h-11 cursor-pointer items-center gap-2 text-label">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={value.includes(tag.id)}
            onChange={() => onChange(value.includes(tag.id) ? value.filter((id) => id !== tag.id) : [...value, tag.id])}
          />
          {tag.titleEn}
        </label>
      ))}
    </fieldset>
  );
}

/** Cover, pictures in order and the look-inside PDF. These save at once, so they need a saved book. */
export function FilesSection({ book }: { book: StaffBook | null }) {
  const { t } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const can = useShopCan();
  const cover = useBookCover();
  const images = useBookImages();
  const progress = useUploadProgress();
  const sample = useBookSample(progress.onProgress);

  if (!book) {
    return <p className="text-body text-muted">{t("shopCatalogAdmin.editor.saveFirst")}</p>;
  }

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      toast({ title: t("shopCatalogAdmin.common.saved"), tone: "ok" });
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  const bookId = book.id;
  return (
    <div className="grid gap-8">
      <div className="grid gap-3">
        <h3 className="text-label font-semibold">{t("shopCatalogAdmin.editor.cover")}</h3>
        <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.coverHint")}</p>
        <div className="flex flex-wrap items-start gap-4">
          <span className="block w-28 shrink-0">
            <StaffCover path={book.coverUrl} title={book.title} />
          </span>
          <div className="grid min-w-0 flex-1 gap-3">
            <FileDrop
              accept="image"
              maxBytes={10 * MB}
              uploading={cover.isPending}
              onFile={(file) => void run(() => cover.mutateAsync({ id: bookId, file }))}
            />
            {book.coverUrl && can.edit ? (
              <Button variant="ghost" onClick={() => void run(() => cover.mutateAsync({ id: bookId, file: null }))}>
                {t("shopCatalogAdmin.editor.coverRemove")}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid gap-3">
        <h3 className="text-label font-semibold">{t("shopCatalogAdmin.editor.gallery")}</h3>
        <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.galleryHint")}</p>
        {book.images.length > 0 ? (
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {book.images.map((image, index) => (
              <li key={image.id} className="grid gap-2">
                <StaffCover path={image.url} title={book.title} />
                <div className="flex flex-wrap gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t("shopCatalogAdmin.editor.imageUp")}
                    disabled={index === 0}
                    onClick={() => {
                      const ids = book.images.map((item) => item.id);
                      [ids[index], ids[index - 1]] = [ids[index - 1], ids[index]];
                      void run(() => images.mutateAsync({ kind: "order", id: bookId, ids }));
                    }}
                  >
                    <ArrowUp aria-hidden="true" className="size-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t("shopCatalogAdmin.editor.imageDown")}
                    disabled={index === book.images.length - 1}
                    onClick={() => {
                      const ids = book.images.map((item) => item.id);
                      [ids[index], ids[index + 1]] = [ids[index + 1], ids[index]];
                      void run(() => images.mutateAsync({ kind: "order", id: bookId, ids }));
                    }}
                  >
                    <ArrowDown aria-hidden="true" className="size-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    aria-label={t("shopCatalogAdmin.editor.imageRemove")}
                    onClick={() => void run(() => images.mutateAsync({ kind: "remove", id: bookId, imageId: image.id }))}
                  >
                    <X aria-hidden="true" className="size-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        ) : null}
        <FileDrop
          accept="image"
          maxBytes={10 * MB}
          uploading={images.isPending}
          onFile={(file) => void run(() => images.mutateAsync({ kind: "add", id: bookId, file }))}
        />
      </div>

      <div className="grid gap-3">
        <h3 className="text-label font-semibold">{t("shopCatalogAdmin.editor.sample")}</h3>
        <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.sampleHint")}</p>
        {book.sampleName ? (
          <p className="text-label">{t("shopCatalogAdmin.editor.sampleCurrent", { name: book.sampleName })}</p>
        ) : null}
        <FileDrop
          accept="pdf"
          maxBytes={30 * MB}
          uploading={sample.isPending && progress.percent !== null}
          progress={progress.percent ?? 0}
          onFile={(file) =>
            void run(async () => {
              progress.start();
              try {
                return await sample.mutateAsync({ id: bookId, file });
              } finally {
                progress.done();
              }
            })
          }
        />
        {book.sampleUrl && can.edit ? (
          <Button variant="ghost" onClick={() => void run(() => sample.mutateAsync({ id: bookId, file: null }))}>
            {t("shopCatalogAdmin.editor.sampleRemove")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

const STATUS_TONE: Record<StaffBook["status"], PillTone> = { DRAFT: "muted", PUBLISHED: "ok", HIDDEN: "warn" };

/**
 * The side panel: the card as the shop will show it (the kit card, fed from the form, so it follows every change), the status,
 * and publish, hide, duplicate and delete by permission. Publish waits for a save, because the server publishes the saved book.
 */
export function BookAside({
  form,
  book,
  dirty,
  saving,
  writerNames,
  onPublish,
  onHide,
  onDuplicate,
  onDelete,
  busy,
}: {
  form: BookForm;
  book: StaffBook | null;
  dirty: boolean;
  saving: boolean;
  writerNames: StaffWriter[];
  onPublish: () => void;
  onHide: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  busy: boolean;
}) {
  const { t } = useLocale();
  const can: ShopCan = useShopCan();
  // The server lets only a publisher save a published book, so the others see it read-only.
  const lockedPublished = book?.status === "PUBLISHED" && !can.publish;
  const coverUrl = useStaffImageUrl(book?.coverUrl);
  const today = useMemo(() => dhakaToday(), []);
  const price = previewPrice(form, today);
  const stock = previewAvailability(form, book?.stockQty ?? null);
  const title = form.title.trim() || t("shopCatalogAdmin.editor.untitled");
  const card: BookCard = {
    id: book?.id ?? "preview",
    title,
    subtitle: form.subtitle.trim() || null,
    language: form.language,
    writers: form.writerIds
      .map((id) => writerNames.find((writer) => writer.id === id))
      .filter((writer): writer is StaffWriter => Boolean(writer))
      .map((writer) => ({ id: writer.id, nameEn: writer.nameEn, nameBn: writer.nameBn })),
    publisher: form.publisher.trim() || null,
    coverUrl,
    price,
    availability: stock.availability as Availability,
    stockLeft: stock.stockLeft,
    badges: [],
    rating: null,
    own: form.own,
    categoryId: form.categoryId || null,
  };

  return (
    <aside className="grid gap-5 rounded-card border border-border bg-card p-4 lg:sticky lg:top-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-card-title font-extrabold text-text">{t("shopCatalogAdmin.editor.asideTitle")}</h2>
        {book ? <Pill tone={STATUS_TONE[book.status]}>{t(statusKey(book.status))}</Pill> : null}
      </div>
      <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.asidePreviewHint")}</p>
      <div className="mx-auto w-full max-w-[12rem]" aria-label={t("shopCatalogAdmin.editor.asideTitle")}>
        <div inert>
          <ShopBookCard book={card} showAdd={false} />
        </div>
      </div>

      <div className="grid gap-2">
        {lockedPublished ? <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.publishedReadOnly")}</p> : null}
        {can.edit && !lockedPublished ? (
          <Button type="submit" form="book-form" loading={saving} disabled={!dirty && book !== null}>
            {t("shopCatalogAdmin.common.save")}
          </Button>
        ) : null}
        {book && can.publish && book.status !== "PUBLISHED" ? (
          <>
            <Button variant="secondary" disabled={dirty || busy} onClick={onPublish}>
              {t("shopCatalogAdmin.common.publish")}
            </Button>
            {dirty ? <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.publishNeedsSave")}</p> : null}
          </>
        ) : null}
        {book && can.publish && book.status === "PUBLISHED" ? (
          <Button variant="secondary" disabled={busy} onClick={onHide}>
            {t("shopCatalogAdmin.common.hide")}
          </Button>
        ) : null}
        {book && can.edit ? (
          <Button variant="ghost" disabled={busy} onClick={onDuplicate}>
            {t("shopCatalogAdmin.common.duplicate")}
          </Button>
        ) : null}
        {book && can.delete ? (
          <Button variant="danger" disabled={busy} onClick={onDelete}>
            {t("shopCatalogAdmin.common.delete")}
          </Button>
        ) : null}
      </div>
    </aside>
  );
}

function statusKey(status: StaffBook["status"]): string {
  return status === "PUBLISHED"
    ? "shopCatalogAdmin.books.statusPublished"
    : status === "HIDDEN"
      ? "shopCatalogAdmin.books.statusHidden"
      : "shopCatalogAdmin.books.statusDraft";
}
