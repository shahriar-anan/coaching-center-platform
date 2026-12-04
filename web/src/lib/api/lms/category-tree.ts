import type { LmsCategory } from "@/lib/api/lms/types";
import { pickTitle } from "@/lib/format";
import type { Locale } from "@/i18n/locale-context";

/**
 * Course categories as a tree (V113). The API sends them flat, with `parentId`; the screens build what they show from that list
 * with these helpers. A category whose parent the list does not hold is treated as a top-level one, and a loop in the data stops
 * at the repeat, so a walk always ends.
 */

/** The student page address of a category. */
export const coursesCategoryHref = (id: string) => `/courses/c/${id}`;

const parentOf = (category: LmsCategory) => category.parentId ?? null;

/** The categories directly under `parentId` (null is the top level), in position order. */
export function childrenOf(all: LmsCategory[], parentId: string | null): LmsCategory[] {
  const known = new Set(all.map((category) => category.id));
  return all
    .filter((category) => (parentId === null ? parentOf(category) === null || !known.has(parentOf(category) as string) : parentOf(category) === parentId))
    .sort((a, b) => a.position - b.position || a.titleEn.localeCompare(b.titleEn));
}

/** The category and its ancestors, top level first, or null when the id is not in the list. */
export function categoryChain(all: LmsCategory[], id: string): LmsCategory[] | null {
  const byId = new Map(all.map((category) => [category.id, category]));
  const chain: LmsCategory[] = [];
  const seen = new Set<string>();
  let current = byId.get(id);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.unshift(current);
    const parent = parentOf(current);
    current = parent ? byId.get(parent) : undefined;
  }
  return chain.length ? chain : null;
}

/** Every category in tree order (a category, then its subcategories, depth first), with its depth from the top (0). */
export function treeRows(all: LmsCategory[]): { category: LmsCategory; depth: number }[] {
  const out: { category: LmsCategory; depth: number }[] = [];
  const seen = new Set<string>();
  const walk = (parentId: string | null, depth: number) => {
    for (const category of childrenOf(all, parentId)) {
      if (seen.has(category.id)) continue;
      seen.add(category.id);
      out.push({ category, depth });
      walk(category.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/** The ids of a category and of everything under it. */
export function subtreeIds(all: LmsCategory[], id: string): Set<string> {
  const found = new Set<string>([id]);
  const pending = [id];
  while (pending.length) {
    const current = pending.pop() as string;
    for (const category of all) {
      if (parentOf(category) === current && !found.has(category.id)) {
        found.add(category.id);
        pending.push(category.id);
      }
    }
  }
  return found;
}

/** "Law › Bar exam": the titles on the way to a category. Empty when the id is unknown. */
export function categoryPathLabel(all: LmsCategory[], id: string, locale: Locale): string {
  return (categoryChain(all, id) ?? []).map((category) => pickTitle(category, locale)).join(" › ");
}
