"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/i18n/locale-context";
import { useShopErrorText } from "@/lib/api/shop/client";
import {
  useBookState,
  useDeleteBook,
  useDuplicateBook,
  useSaveBook,
  useStaffBook,
  useStaffTaxonomy,
  usePublishers,
} from "@/lib/api/shop/admin-catalog";
import type { StaffBook } from "@/lib/api/shop/types";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TextInput } from "@/components/ui/text-input";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { titleOf } from "@/components/shop/kit/shop-text";
import { formatNumber } from "@/lib/format";
import { BookFacts } from "@/components/shop/admin/activity/book-facts";
import { useShopCan } from "./shop-can";
import {
  bookInputFromForm,
  formFromBook,
  formKey,
  validateBookForm,
  type BookForm,
  type BookFormErrors,
  type FieldCode,
} from "./book-form";
import { FilesSection, TagChecks, WriterPicker } from "./book-editor-parts";
import { BookActionBar } from "./book-action-bar";
import { BookPreviewDialog } from "./book-preview-dialog";

/** A book's editor. `id` is "new" for a new book. The form starts from the saved book and is kept on its own afterwards. */
export function BookEditor({ id }: { id: string }) {
  const { t } = useLocale();
  const isNew = id === "new";
  const book = useStaffBook(isNew ? undefined : id);
  if (!isNew && book.isPending) {
    return <Skeleton variant="card" count={2} />;
  }
  if (!isNew && book.isError) {
    return <ErrorState error={book.error} onRetry={() => void book.refetch()} />;
  }
  return (
    <div className="grid gap-6">
      <BookEditorView key={isNew ? "new" : id} book={isNew ? null : (book.data ?? null)} title={t("shopCatalogAdmin.editor.newTitle")} />
    </div>
  );
}

function BookEditorView({ book, title }: { book: StaffBook | null; title: string }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const can = useShopCan();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const save = useSaveBook();
  const state = useBookState();
  const remove = useDeleteBook();
  const copy = useDuplicateBook();
  const categories = useStaffTaxonomy("categories");
  const [initial] = useState(() => formFromBook(book));
  const [form, setForm] = useState<BookForm>(initial);
  const [baseline, setBaseline] = useState(() => formKey(initial));
  const publishers = usePublishers(form.publisher.trim());
  const [submitted, setSubmitted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const dirty = formKey(form) !== baseline;
  const errors: BookFormErrors = validateBookForm(form);
  const shown: BookFormErrors = submitted ? errors : {};
  const busy = save.isPending || state.isPending || remove.isPending || copy.isPending;

  // Prices of a published book, and the student price, are the Master Admin's to change.
  const priceLocked = !can.money && book?.status === "PUBLISHED";
  const studentLocked = !can.money;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    const guard = (event: globalThis.MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (link && !window.confirm(t("shopCatalogAdmin.editor.leave"))) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guard, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guard, true);
    };
  }, [dirty, t]);

  function set<K extends keyof BookForm>(key: K, value: BookForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length > 0) {
      toast({ title: t("shopCatalogAdmin.common.checkFields"), tone: "danger" });
      return;
    }
    const startCount = form.stockCounted && (book === null || book.stockQty == null);
    try {
      const saved = await save.mutateAsync({ id: book?.id, book: bookInputFromForm(form, { startCount }) });
      setBaseline(formKey(form));
      setSubmitted(false);
      if (book === null) {
        toast({ title: t("shopCatalogAdmin.editor.created"), tone: "ok" });
        router.replace(`/staff/bookstore/books/${saved.id}`);
      } else {
        toast({ title: t("shopCatalogAdmin.common.saved"), tone: "ok" });
      }
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  async function act(action: () => Promise<unknown>, done: string) {
    try {
      await action();
      toast({ title: done, tone: "ok" });
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  function fieldError(key: keyof BookForm): string | undefined {
    const code: FieldCode | undefined = shown[key];
    return code ? t(`shopCatalogAdmin.editor.invalid.${code}`) : undefined;
  }

  const bookId = book?.id;

  return (
    <>
      <PageHeader
        title={book ? form.title.trim() || title : title}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopCatalogAdmin.books.title"), href: "/staff/bookstore/books" },
          { label: book ? form.title.trim() || title : title },
        ]}
      />
      {book ? <BookFacts bookId={book.id} /> : null}

      <div className="grid min-w-0 gap-6">
        <BookActionBar
          book={book}
          dirty={dirty}
          saving={save.isPending}
          busy={busy}
          onPreview={() => setPreviewing(true)}
          onPublish={() => void act(() => state.mutateAsync({ id: bookId ?? "", action: "publish" }), t("shopCatalogAdmin.common.publish"))}
          onHide={() => void act(() => state.mutateAsync({ id: bookId ?? "", action: "hide" }), t("shopCatalogAdmin.common.hide"))}
          onDuplicate={() => {
            if (!bookId) return;
            void copy
              .mutateAsync(bookId)
              .then((made) => {
                toast({ title: t("shopCatalogAdmin.books.duplicated"), tone: "ok" });
                router.push(`/staff/bookstore/books/${made.id}`);
              })
              .catch((error: unknown) => toast({ title: errorText(error), tone: "danger" }));
          }}
          onDelete={() => setConfirmDelete(true)}
        />
        <form id="book-form" className="grid min-w-0 gap-6" onSubmit={submit} noValidate>
          <section className="grid min-w-0 grid-cols-1 gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
            <h2 className="text-card-title font-extrabold text-text">{t("shopCatalogAdmin.editor.sections.basics")}</h2>
            <Field label={t("shopCatalogAdmin.editor.title")} required error={fieldError("title")}>
              <TextInput value={form.title} onChange={(event) => set("title", event.target.value)} invalid={Boolean(shown.title)} />
            </Field>
            <Field label={t("shopCatalogAdmin.editor.subtitle")}>
              <TextInput value={form.subtitle} onChange={(event) => set("subtitle", event.target.value)} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("shopCatalogAdmin.editor.language")}>
                <SegmentedControl
                  ariaLabel={t("shopCatalogAdmin.editor.language")}
                  value={form.language}
                  onChange={(value) => set("language", value as BookForm["language"])}
                  options={[
                    { value: "BN", label: t("shopCatalogAdmin.editor.langBn") },
                    { value: "EN", label: t("shopCatalogAdmin.editor.langEn") },
                    { value: "BOTH", label: t("shopCatalogAdmin.editor.langBoth") },
                  ]}
                />
              </Field>
              <Field label={t("shopCatalogAdmin.editor.category")}>
                <Select value={form.categoryId} onChange={(event) => set("categoryId", event.target.value)}>
                  <option value="">{t("shopCatalogAdmin.editor.noCategory")}</option>
                  {(categories.data ?? []).map((item) => (
                    <option key={item.id} value={item.id}>
                      {titleOf(item, locale)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-2">
              <h3 className="text-label font-semibold">{t("shopCatalogAdmin.editor.writers")}</h3>
              <WriterPicker value={form.writerIds} onChange={(ids) => set("writerIds", ids)} />
            </div>
            <div className="grid gap-2">
              <h3 className="text-label font-semibold">{t("shopCatalogAdmin.editor.tags")}</h3>
              <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.tagsHint")}</p>
              <TagChecks value={form.tagIds} onChange={(ids) => set("tagIds", ids)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("shopCatalogAdmin.editor.publisher")} hint={t("shopCatalogAdmin.editor.publisherHint")}>
                <TextInput
                  value={form.publisher}
                  list="book-publishers"
                  onChange={(event) => set("publisher", event.target.value)}
                />
              </Field>
              <datalist id="book-publishers">
                {(publishers.data ?? []).map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              <Field label={t("shopCatalogAdmin.editor.edition")}>
                <TextInput value={form.edition} onChange={(event) => set("edition", event.target.value)} />
              </Field>
              <Field label={t("shopCatalogAdmin.editor.year")} error={fieldError("publishedYear")}>
                <NumberInput value={form.publishedYear} onChange={(event) => set("publishedYear", event.target.value)} invalid={Boolean(shown.publishedYear)} />
              </Field>
              <Field label={t("shopCatalogAdmin.editor.pages")} error={fieldError("pages")}>
                <NumberInput value={form.pages} onChange={(event) => set("pages", event.target.value)} invalid={Boolean(shown.pages)} />
              </Field>
              <Field label={t("shopCatalogAdmin.editor.isbn")}>
                <TextInput value={form.isbn} onChange={(event) => set("isbn", event.target.value)} />
              </Field>
              <Field label={t("shopCatalogAdmin.editor.weight")} error={fieldError("weightGrams")}>
                <NumberInput value={form.weightGrams} onChange={(event) => set("weightGrams", event.target.value)} invalid={Boolean(shown.weightGrams)} />
              </Field>
              <Field label={t("shopCatalogAdmin.editor.updatedUpto")} hint={t("shopCatalogAdmin.editor.updatedUptoHint")}>
                <TextInput value={form.updatedUpto} onChange={(event) => set("updatedUpto", event.target.value)} />
              </Field>
            </div>
            <Field label={t("shopCatalogAdmin.editor.aliases")} hint={t("shopCatalogAdmin.editor.aliasesHint")}>
              <TextInput value={form.aliases} onChange={(event) => set("aliases", event.target.value)} />
            </Field>
            <Switch
              checked={form.own}
              onCheckedChange={(own) => set("own", own)}
              label={t("shopCatalogAdmin.editor.own")}
              showLabel
            />
          </section>

          <section className="grid min-w-0 grid-cols-1 gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
            <h2 className="text-card-title font-extrabold text-text">{t("shopCatalogAdmin.editor.sections.description")}</h2>
            <RichTextEditor
              label={t("shopCatalogAdmin.editor.descriptionLabel")}
              hideLabel
              value={form.description}
              onChange={(html) => set("description", html)}
            />
            <h2 className="text-card-title font-extrabold text-text">{t("shopCatalogAdmin.editor.sections.contents")}</h2>
            <Field label={t("shopCatalogAdmin.editor.contentsLabel")} hint={t("shopCatalogAdmin.editor.contentsHint")}>
              <Textarea rows={6} value={form.contents} onChange={(event) => set("contents", event.target.value)} />
            </Field>
          </section>

          <section className="grid min-w-0 grid-cols-1 gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
            <h2 className="text-card-title font-extrabold text-text">{t("shopCatalogAdmin.editor.sections.prices")}</h2>
            {priceLocked ? <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.priceLockedPublished")}</p> : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("shopCatalogAdmin.editor.listPrice")} required error={fieldError("listPrice")}>
                <NumberInput
                  min={0}
                  value={form.listPrice}
                  disabled={priceLocked}
                  onChange={(event) => set("listPrice", event.target.value)}
                  invalid={Boolean(shown.listPrice)}
                />
              </Field>
              <Field label={t("shopCatalogAdmin.editor.salePrice")} hint={t("shopCatalogAdmin.editor.salePriceHint")} error={fieldError("salePrice")}>
                <NumberInput
                  min={0}
                  value={form.salePrice}
                  disabled={priceLocked}
                  onChange={(event) => set("salePrice", event.target.value)}
                  invalid={Boolean(shown.salePrice)}
                />
              </Field>
              <Field label={t("shopCatalogAdmin.editor.saleStart")}>
                <TextInput
                  type="date"
                  value={form.saleStartsAt}
                  disabled={priceLocked}
                  onChange={(event) => set("saleStartsAt", event.target.value)}
                />
              </Field>
              <Field label={t("shopCatalogAdmin.editor.saleEnd")} error={fieldError("saleEndsAt")}>
                <TextInput
                  type="date"
                  value={form.saleEndsAt}
                  disabled={priceLocked}
                  onChange={(event) => set("saleEndsAt", event.target.value)}
                  invalid={Boolean(shown.saleEndsAt)}
                />
              </Field>
            </div>
            <Field
              label={t("shopCatalogAdmin.editor.studentPrice")}
              hint={studentLocked ? t("shopCatalogAdmin.editor.studentLocked") : t("shopCatalogAdmin.editor.studentPriceHint")}
              error={fieldError("studentPrice")}
            >
              <NumberInput
                min={0}
                value={form.studentPrice}
                disabled={studentLocked}
                onChange={(event) => set("studentPrice", event.target.value)}
                invalid={Boolean(shown.studentPrice)}
              />
            </Field>
          </section>

          <section className="grid min-w-0 grid-cols-1 gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
            <h2 className="text-card-title font-extrabold text-text">{t("shopCatalogAdmin.editor.sections.stock")}</h2>
            <Switch
              checked={form.stockCounted}
              onCheckedChange={(counted) => set("stockCounted", counted)}
              label={t("shopCatalogAdmin.editor.countStock")}
              showLabel
            />
            <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.countStockHint")}</p>
            {form.stockCounted ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {book?.stockQty == null ? (
                  <Field label={t("shopCatalogAdmin.editor.startCount")} hint={t("shopCatalogAdmin.editor.startCountHint")} error={fieldError("stockQty")}>
                    <NumberInput min={0} step={1} value={form.stockQty} onChange={(event) => set("stockQty", event.target.value)} invalid={Boolean(shown.stockQty)} />
                  </Field>
                ) : (
                  <p className="text-body font-semibold tabular-nums">
                    {t("shopCatalogAdmin.editor.currentCount", { count: formatNumber(book.stockQty, locale) })}
                  </p>
                )}
                <Field label={t("shopCatalogAdmin.editor.lowAt")} hint={t("shopCatalogAdmin.editor.lowAtHint")} error={fieldError("lowStockLevel")}>
                  <NumberInput min={0} step={1} value={form.lowStockLevel} onChange={(event) => set("lowStockLevel", event.target.value)} invalid={Boolean(shown.lowStockLevel)} />
                </Field>
              </div>
            ) : (
              <Switch
                checked={form.manualInStock}
                onCheckedChange={(inStock) => set("manualInStock", inStock)}
                label={t("shopCatalogAdmin.editor.manualIn")}
                showLabel
              />
            )}
            {!form.stockCounted ? <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.manualHint")}</p> : null}
          </section>
        </form>
      </div>

      <section className="grid min-w-0 grid-cols-1 gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
        <h2 className="text-card-title font-extrabold text-text">{t("shopCatalogAdmin.editor.sections.files")}</h2>
        <FilesSection book={book} />
      </section>

      {previewing ? <BookPreviewDialog open onOpenChange={setPreviewing} form={form} book={book} dirty={dirty} /> : null}

      {confirmDelete && book ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirmDelete(false);
          }}
          title={t("shopCatalogAdmin.editor.delete")}
          body={t("shopCatalogAdmin.editor.deleteBody")}
          confirmLabel={t("shopCatalogAdmin.editor.delete")}
          tone="danger"
          onConfirm={async () => {
            try {
              await remove.mutateAsync(book.id);
              toast({ title: t("shopCatalogAdmin.editor.deleted"), tone: "ok" });
              router.replace("/staff/bookstore/books");
            } catch (error) {
              throw new Error(errorText(error));
            }
          }}
        />
      ) : null}
    </>
  );
}
