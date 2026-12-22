"use client";

import { useLocale } from "@/i18n/locale-context";
import type { StaffBook } from "@/lib/api/shop/types";
import { Button } from "@/components/ui/button";
import { Pill, type PillTone } from "@/components/ui/pill";
import { useShopCan } from "./shop-can";

const STATUS_TONE: Record<StaffBook["status"], PillTone> = { DRAFT: "muted", PUBLISHED: "ok", HIDDEN: "warn" };

/**
 * The bar above the book form, under the page header: the status, Save (the book form's submit button, by `form`), Publish or Hide,
 * Duplicate and Delete, each by the same permission and state as the old side panel. Publish waits for a save, because the server
 * publishes the saved book.
 */
export function BookActionBar({
  book,
  dirty,
  saving,
  busy,
  onPreview,
  onPublish,
  onHide,
  onDuplicate,
  onDelete,
}: {
  book: StaffBook | null;
  dirty: boolean;
  saving: boolean;
  busy: boolean;
  onPreview: () => void;
  onPublish: () => void;
  onHide: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { t } = useLocale();
  const can = useShopCan();
  // The server lets only a publisher save a published book, so the others see it read-only.
  const lockedPublished = book?.status === "PUBLISHED" && !can.publish;

  return (
    <div className="sticky top-0 z-20 grid gap-3 rounded-card border border-border bg-card/95 p-3 shadow-elev-1 backdrop-blur sm:p-4 lg:flex lg:flex-wrap lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        {book ? <Pill tone={STATUS_TONE[book.status]}>{t(statusKey(book.status))}</Pill> : null}
        {lockedPublished ? <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.publishedReadOnly")}</p> : null}
        {book && can.publish && book.status !== "PUBLISHED" && dirty ? (
          <p className="text-meta text-muted">{t("shopCatalogAdmin.editor.publishNeedsSave")}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {can.edit && !lockedPublished ? (
          <Button type="submit" form="book-form" loading={saving} disabled={!dirty && book !== null}>
            {t("shopCatalogAdmin.common.save")}
          </Button>
        ) : null}
        <Button variant="secondary" onClick={onPreview}>
          {t("shopCatalogAdmin.editor.preview")}
        </Button>
        {book && can.publish && book.status !== "PUBLISHED" ? (
          <Button variant="secondary" disabled={dirty || busy} onClick={onPublish}>
            {t("shopCatalogAdmin.common.publish")}
          </Button>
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
    </div>
  );
}

function statusKey(status: StaffBook["status"]): string {
  return status === "PUBLISHED"
    ? "shopCatalogAdmin.books.statusPublished"
    : status === "HIDDEN"
      ? "shopCatalogAdmin.books.statusHidden"
      : "shopCatalogAdmin.books.statusDraft";
}
