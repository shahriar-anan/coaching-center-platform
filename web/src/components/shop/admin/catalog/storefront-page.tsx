"use client";

import { useLocale } from "@/i18n/locale-context";
import { PageHeader } from "@/components/ui/page-header";
import { BannersPanel } from "./storefront-banners";
import { SectionsPanel } from "./storefront-sections";
import { PreviewPanel, SearchesPanel } from "./storefront-preview";

/** The storefront: the sections and banners the home shows, a preview on a chosen day, and the searches that found nothing. */
export function StorefrontPage() {
  const { t } = useLocale();
  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("shopCatalogAdmin.storefront.title")}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopCatalogAdmin.storefront.title") },
        ]}
      />
      <p className="text-body text-muted">{t("shopCatalogAdmin.storefront.lead")}</p>
      <SectionsPanel />
      <BannersPanel />
      <PreviewPanel />
      <SearchesPanel />
    </div>
  );
}
