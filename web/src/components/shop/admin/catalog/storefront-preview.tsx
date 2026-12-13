"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatDateTime } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import { useDismissSearchMiss, useSearchMisses, useStorefrontPreview } from "@/lib/api/shop/admin-catalog";
import type { BannerView, SectionView } from "@/lib/api/shop/types";
import { BookCard } from "@/components/shop/kit/book-card";
import { SetCard } from "@/components/shop/kit/set-card";
import { ShelfRow } from "@/components/shop/kit/shelf-row";
import { titleOf } from "@/components/shop/kit/shop-text";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { dhakaToday } from "./book-form";
import { useShopCan } from "./shop-can";
import { useStaffImageUrl } from "./staff-file";

/** A banner in the preview: its picture (fetched with the sign-in token) and its words. */
function PreviewBanner({ banner }: { banner: BannerView }) {
  const { locale } = useLocale();
  const url = useStaffImageUrl(banner.imageUrl);
  const title = titleOf(banner, locale);
  const subtitle = locale === "bn" ? banner.subtitleBn || banner.subtitleEn : banner.subtitleEn || banner.subtitleBn;
  return (
    <figure className="relative aspect-[16/7] overflow-hidden rounded-card bg-band text-on-band">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={title} className="absolute inset-0 size-full object-cover" />
      ) : null}
      <figcaption className="absolute inset-x-0 bottom-0 grid gap-1 bg-gradient-to-t from-band/90 p-4">
        <span className="text-card-title font-extrabold">{title}</span>
        {subtitle ? <span className="text-meta">{subtitle}</span> : null}
      </figcaption>
    </figure>
  );
}

/** One section as the home would draw it: a shelf of kit cards or set cards. The cards are inert, so the preview has no links. */
function PreviewSection({ section }: { section: SectionView }) {
  const { locale } = useLocale();
  const title = titleOf(section, locale);
  if (section.sets && section.sets.length > 0) {
    return (
      <ShelfRow title={title}>
        {section.sets.map((set) => (
          <div key={set.id} inert>
            <SetCard set={set} />
          </div>
        ))}
      </ShelfRow>
    );
  }
  return (
    <ShelfRow title={title}>
      {(section.books ?? []).map((book) => (
        <div key={book.id} inert>
          <BookCard book={book} showAdd={false} />
        </div>
      ))}
    </ShelfRow>
  );
}

/** The home as it would show on a chosen day, including sections still hidden (contracts 3.4). Read only. */
export function PreviewPanel() {
  const { t } = useLocale();
  const [day, setDay] = useState(() => dhakaToday());
  const home = useStorefrontPreview(day);
  const data = home.data;
  const nothing = data && data.banners.length === 0 && data.sections.every((section) => (section.books ?? []).length === 0 && (section.sets ?? []).length === 0);

  return (
    <section aria-labelledby="preview-title" className="grid gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
      <h2 id="preview-title" className="text-card-title font-extrabold text-text">
        {t("shopCatalogAdmin.storefront.previewTitle")}
      </h2>
      <p className="text-meta text-muted">{t("shopCatalogAdmin.storefront.previewHint")}</p>
      <Field label={t("shopCatalogAdmin.storefront.previewDay")}>
        <TextInput type="date" value={day} onChange={(event) => setDay(event.target.value)} />
      </Field>
      {home.isPending ? <Skeleton variant="card" count={1} /> : null}
      {home.isError ? <ErrorState error={home.error} onRetry={() => void home.refetch()} /> : null}
      {data ? (
        <div className="grid gap-6">
          {data.banners.map((banner) => (
            <PreviewBanner key={banner.id} banner={banner} />
          ))}
          {data.sections.map((section) => (
            <PreviewSection key={section.id} section={section} />
          ))}
          {nothing ? <EmptyState title={t("shopCatalogAdmin.storefront.previewEmpty")} /> : null}
        </div>
      ) : null}
    </section>
  );
}

/** Searches that found nothing, with a dismiss once they are handled (contracts 3.4). */
export function SearchesPanel() {
  const { t, locale } = useLocale();
  const can = useShopCan();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const misses = useSearchMisses();
  const dismiss = useDismissSearchMiss();
  const list = misses.data ?? [];

  async function drop(query: string) {
    try {
      await dismiss.mutateAsync(query);
      toast({ title: t("shopCatalogAdmin.storefront.dismissed"), tone: "ok" });
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  return (
    <section id="searches" aria-labelledby="searches-title" className="grid gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
      <h2 id="searches-title" className="text-card-title font-extrabold text-text">
        {t("shopCatalogAdmin.storefront.searchesTitle")}
      </h2>
      <p className="text-meta text-muted">{t("shopCatalogAdmin.storefront.searchesHint")}</p>
      {misses.isError ? <ErrorState error={misses.error} onRetry={() => void misses.refetch()} /> : null}
      {!misses.isPending && list.length === 0 && !misses.isError ? (
        <EmptyState title={t("shopCatalogAdmin.storefront.searchesEmpty")} />
      ) : null}
      {list.length > 0 ? (
        <ul className="grid gap-2">
          {list.map((miss) => (
            <li key={miss.query} className="flex flex-wrap items-center gap-3 rounded-control border border-border px-3 py-2">
              <span className="min-w-0 flex-1 break-words font-semibold">{miss.query}</span>
              <span className="text-meta tabular-nums text-muted">
                {t("shopCatalogAdmin.storefront.searchCount", { count: miss.count })}
              </span>
              <span className="text-meta text-muted">{formatDateTime(miss.lastAt, locale)}</span>
              {can.edit ? (
                <Button size="sm" variant="ghost" loading={dismiss.isPending} onClick={() => void drop(miss.query)}>
                  {t("shopCatalogAdmin.storefront.dismiss")}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
