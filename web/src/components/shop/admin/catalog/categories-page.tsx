"use client";

import { TaxonomyPage } from "./taxonomy-page";

/** Book categories: one per book (contracts 3.3). */
export function ShopCategoriesPage() {
  return <TaxonomyPage kind="categories" />;
}
