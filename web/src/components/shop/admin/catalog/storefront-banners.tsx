"use client";

import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { useShopErrorText } from "@/lib/api/shop/client";
import { useDeleteBanner, useOrderBanners, useSaveBanner, useStaffBanners, useStaffBook, useStaffSets, type BannerInput } from "@/lib/api/shop/admin-catalog";
import type { StaffBanner, StaffBookRow } from "@/lib/api/shop/types";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { FileDrop } from "@/components/ui/file-drop";
import { Pill } from "@/components/ui/pill";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, type Column } from "@/components/ui/table";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { BookFinder } from "./book-finder";
import { useShopCan, type ShopCan } from "./shop-can";
import { useStaffImageUrl } from "./staff-file";

const MB = 1024 * 1024;

/** A banner's picture as a thumbnail. Staff pictures need the sign-in token, so they go through the file loader. */
function BannerThumb({ path, alt }: { path: string; alt: string }) {
  const url = useStaffImageUrl(path);
  return (
    <span className="block aspect-[4/3] w-28 overflow-hidden rounded-control bg-band">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={alt} className="size-full object-cover" />
      ) : null}
    </span>
  );
}

/** The home banners: order with buttons, the picture, the dates and whether the shop shows it. */
export function BannersPanel() {
  const { t } = useLocale();
  const can = useShopCan();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const banners = useStaffBanners();
  const order = useOrderBanners();
  const remove = useDeleteBanner();
  const [editing, setEditing] = useState<StaffBanner | "new" | null>(null);
  const [deleting, setDeleting] = useState<StaffBanner | null>(null);
  const list = banners.data ?? [];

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

  const columns: Column<StaffBanner>[] = [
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
      key: "picture",
      header: t("shopCatalogAdmin.storefront.bannerImage"),
      cell: (row) => <BannerThumb path={row.imageUrl} alt={row.titleEn} />,
    },
    {
      key: "title",
      header: t("shopCatalogAdmin.storefront.bannerTitleEn"),
      cell: (row) => (
        <span className="grid gap-0.5">
          <span className="font-semibold">{row.titleEn}</span>
          <span className="text-meta text-muted">{row.titleBn}</span>
        </span>
      ),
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
    <section aria-labelledby="banners-title" className="grid gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="banners-title" className="text-card-title font-extrabold text-text">
          {t("shopCatalogAdmin.storefront.bannersTitle")}
        </h2>
        {can.edit ? <Button size="sm" onClick={() => setEditing("new")}>{t("shopCatalogAdmin.storefront.bannerAdd")}</Button> : null}
      </div>
      {banners.isError ? (
        <ErrorState error={banners.error} onRetry={() => void banners.refetch()} />
      ) : (
        <Table columns={columns} rows={list} rowKey={(row) => row.id} loading={banners.isPending} empty={<EmptyState title={t("shopCatalogAdmin.storefront.bannerEmpty")} />} />
      )}

      {editing !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          title={t(editing === "new" ? "shopCatalogAdmin.storefront.bannerNew" : "shopCatalogAdmin.storefront.bannerEdit")}
        >
          <BannerForm banner={editing === "new" ? null : editing} can={can} onDone={() => setEditing(null)} onCancel={() => setEditing(null)} />
        </Dialog>
      ) : null}

      {deleting ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDeleting(null);
          }}
          title={t("shopCatalogAdmin.common.delete")}
          body={t("shopCatalogAdmin.storefront.bannerDeleteBody")}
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

type LinkKind = "none" | "book" | "set" | "other";

const UUID = "[0-9a-fA-F-]{36}";
const BOOK_LINK = new RegExp(`^/books/(${UUID})$`);
const SET_LINK = new RegExp(`^/books/sets/(${UUID})$`);

/** What a saved link points at: a book, a set, another address, or nothing. */
function linkOf(url: string | null | undefined): { kind: LinkKind; id: string; other: string } {
  const value = (url ?? "").trim();
  if (!value) return { kind: "none", id: "", other: "" };
  const set = SET_LINK.exec(value);
  if (set) return { kind: "set", id: set[1], other: "" };
  const book = BOOK_LINK.exec(value);
  if (book) return { kind: "book", id: book[1], other: "" };
  return { kind: "other", id: "", other: value };
}

/**
 * Where the picture leads (PLAN K4): nothing (the picture only), a book found by search, a set picked from the list, or another
 * address. Books and sets are saved as their own pages, /books/{id} and /books/sets/{id}.
 */
function LinkPicker({
  kind,
  id,
  other,
  error,
  onChange,
}: {
  kind: LinkKind;
  id: string;
  other: string;
  error?: string;
  onChange: (next: { kind: LinkKind; id: string; other: string }) => void;
}) {
  const { t } = useLocale();
  const [picked, setPicked] = useState<StaffBookRow | null>(null);
  const savedBook = useStaffBook(kind === "book" && id && picked?.id !== id ? id : undefined);
  const sets = useStaffSets();
  const bookTitle = picked?.id === id ? picked.title : savedBook.data?.title;

  return (
    <div className="grid gap-3">
      <Field label={t("shopCatalogAdmin.storefront.linkTo")} hint={t("shopCatalogAdmin.storefront.linkToHint")}>
        <Select value={kind} onChange={(event) => onChange({ kind: event.target.value as LinkKind, id: "", other: "" })}>
          <option value="none">{t("shopCatalogAdmin.storefront.linkNone")}</option>
          <option value="book">{t("shopCatalogAdmin.storefront.linkBook")}</option>
          <option value="set">{t("shopCatalogAdmin.storefront.linkSet")}</option>
          <option value="other">{t("shopCatalogAdmin.storefront.linkOther")}</option>
        </Select>
      </Field>
      {kind === "book" ? (
        <div className="grid gap-1">
          <BookFinder
            picked={id ? (picked ?? ({ id, title: bookTitle ?? "" } as StaffBookRow)) : null}
            onPick={(row) => {
              setPicked(row);
              onChange({ kind, id: row.id, other: "" });
            }}
            onClear={() => {
              setPicked(null);
              onChange({ kind, id: "", other: "" });
            }}
            caption={id ? t("shopCatalogAdmin.storefront.linkBookChosen", { title: bookTitle ?? "…" }) : t("shopCatalogAdmin.storefront.linkBookPick")}
            clearLabel={t("shopCatalogAdmin.storefront.linkClear")}
          />
          {error ? <p className="text-meta text-danger">{error}</p> : null}
        </div>
      ) : null}
      {kind === "set" ? (
        <Field label={t("shopCatalogAdmin.storefront.linkSet")} error={error}>
          <Select value={id} onChange={(event) => onChange({ kind, id: event.target.value, other: "" })} invalid={Boolean(error)}>
            <option value="">{t("shopCatalogAdmin.storefront.linkSetPick")}</option>
            {(sets.data ?? []).map((set) => (
              <option key={set.id} value={set.id}>
                {set.titleEn}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {kind === "other" ? (
        <Field label={t("shopCatalogAdmin.storefront.bannerLink")} hint={t("shopCatalogAdmin.storefront.bannerLinkHint")} error={error}>
          <TextInput value={other} onChange={(event) => onChange({ kind, id: "", other: event.target.value })} invalid={Boolean(error)} />
        </Field>
      ) : null}
    </div>
  );
}

type BannerFormState = {
  titleEn: string;
  titleBn: string;
  linkKind: LinkKind;
  linkId: string;
  linkOther: string;
  visible: boolean;
  startsAt: string;
  endsAt: string;
};

/**
 * A banner: the title (the picture's description), where it leads, the dates and a 4:3 picture (needed on a new banner). The JSON part
 * and the picture go as one form. The lines under the title are no longer shown on the home, so the form keeps what is saved.
 */
function BannerForm({ banner, can, onDone, onCancel }: { banner: StaffBanner | null; can: ShopCan; onDone: () => void; onCancel: () => void }) {
  const { t } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const save = useSaveBanner();
  const [form, setForm] = useState<BannerFormState>(() => {
    const link = linkOf(banner?.linkUrl);
    return {
      titleEn: banner?.titleEn ?? "",
      titleBn: banner?.titleBn ?? "",
      linkKind: link.kind,
      linkId: link.id,
      linkOther: link.other,
      visible: banner?.visible ?? false,
      startsAt: banner?.startsAt ?? "",
      endsAt: banner?.endsAt ?? "",
    };
  });
  const [image, setImage] = useState<File | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  function setField<K extends keyof BannerFormState>(key: K, value: BannerFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const errors: Partial<Record<keyof BannerFormState | "image", string>> = {};
  const linkUrl =
    form.linkKind === "book" ? `/books/${form.linkId}` : form.linkKind === "set" ? `/books/sets/${form.linkId}` : form.linkKind === "other" ? form.linkOther.trim() : "";
  if (!form.titleEn.trim()) errors.titleEn = t("shopCatalogAdmin.common.required");
  if (!form.titleBn.trim()) errors.titleBn = t("shopCatalogAdmin.common.required");
  if ((form.linkKind === "book" || form.linkKind === "set") && !form.linkId) errors.linkId = t("shopCatalogAdmin.storefront.linkMissing");
  if (form.linkKind === "other" && !/^(\/|https:\/\/)/.test(form.linkOther.trim())) errors.linkId = t("shopCatalogAdmin.storefront.linkBad");
  if (!banner && !image) errors.image = t("shopCatalogAdmin.storefront.bannerImageHint");
  if (form.startsAt && form.endsAt && form.endsAt < form.startsAt) errors.endsAt = t("shopCatalogAdmin.editor.invalid.datesOrder");
  const shown = submitted ? errors : {};

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setFailure(null);
    if (Object.keys(errors).length > 0) return;
    const data: BannerInput = {
      titleEn: form.titleEn.trim(),
      titleBn: form.titleBn.trim(),
      subtitleEn: banner?.subtitleEn ?? null,
      subtitleBn: banner?.subtitleBn ?? null,
      linkUrl: linkUrl || null,
      visible: can.publish ? form.visible : Boolean(banner?.visible),
      startsAt: form.startsAt || null,
      endsAt: form.endsAt || null,
    };
    try {
      await save.mutateAsync({ id: banner?.id, data, image });
      toast({ title: t("shopCatalogAdmin.storefront.saved"), tone: "ok" });
      onDone();
    } catch (error) {
      setFailure(errorText(error));
    }
  }

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <Field label={t("shopCatalogAdmin.storefront.bannerTitleEn")} required error={shown.titleEn}>
        <TextInput value={form.titleEn} onChange={(event) => setField("titleEn", event.target.value)} invalid={Boolean(shown.titleEn)} />
      </Field>
      <Field label={t("shopCatalogAdmin.storefront.bannerTitleBn")} required error={shown.titleBn}>
        <TextInput value={form.titleBn} onChange={(event) => setField("titleBn", event.target.value)} invalid={Boolean(shown.titleBn)} />
      </Field>
      <LinkPicker
        kind={form.linkKind}
        id={form.linkId}
        other={form.linkOther}
        error={shown.linkId}
        onChange={(next) => setForm((current) => ({ ...current, linkKind: next.kind, linkId: next.id, linkOther: next.other }))}
      />
      <div className="grid gap-2">
        <p className="text-label font-medium">{t(banner ? "shopCatalogAdmin.storefront.bannerReplace" : "shopCatalogAdmin.storefront.bannerImage")}</p>
        <FileDrop accept="image" maxBytes={10 * MB} file={undefined} onFile={(file) => setImage(file)} error={shown.image} />
        {image ? <p className="text-meta text-muted">{image.name}</p> : null}
      </div>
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
