import type { Locale } from "@/i18n/locale-context";
import type { WriterRef } from "@/lib/api/shop/types";

/** A writer's name in the reader's language, falling back to the other one. */
export function writerName(writer: WriterRef, locale: Locale): string {
  return locale === "bn" ? writer.nameBn || writer.nameEn : writer.nameEn || writer.nameBn;
}

export function writerNames(writers: WriterRef[], locale: Locale): string {
  return writers.map((writer) => writerName(writer, locale)).join(", ");
}

/** A bilingual title (categories, tags, sets, sections, banners). */
export function titleOf(record: { titleEn: string; titleBn: string }, locale: Locale): string {
  return locale === "bn" ? record.titleBn || record.titleEn : record.titleEn || record.titleBn;
}

export function bookPath(id: string): string {
  return `/books/${id}`;
}

/** The address of the Library's "Free Books" filter (PLAN K2). */
export const FREE_BOOKS = "/books/browse?type=free";
