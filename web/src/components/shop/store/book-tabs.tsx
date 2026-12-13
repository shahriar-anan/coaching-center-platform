"use client";

import Link from "next/link";
import { useState } from "react";
import { BookReviews } from "@/components/shop/buy/book-reviews";
import { titleOf } from "@/components/shop/kit/shop-text";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import { RichTextView } from "@/components/ui/rich-text-view";
import { useLocale } from "@/i18n/locale-context";
import type { BookDetail } from "@/lib/api/shop/types";
import { formatNumber } from "@/lib/format";

type TabKey = "about" | "details" | "contents" | "reviews";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-border py-3 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-meta font-semibold text-muted">{label}</dt>
      <dd className="min-w-0 text-body text-text [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/**
 * The tabs under the book (PLAN 3.3): About (the description), Details (a table of the facts), Contents (one line per entry) and
 * Reviews. The Reviews tab is left out while reviews are switched off.
 */
export function BookTabs({ book }: { book: BookDetail }) {
  const { t, locale } = useLocale();
  const [tab, setTab] = useState<TabKey>("about");
  const tabs: TabItem[] = [
    { value: "about", label: t("shopStore.book.tabs.about") },
    { value: "details", label: t("shopStore.book.tabs.details") },
    { value: "contents", label: t("shopStore.book.tabs.contents") },
    ...(book.reviewsEnabled ? [{ value: "reviews", label: t("shopStore.book.tabs.reviews") }] : []),
  ];
  const current: TabKey = tabs.some((item) => item.value === tab) ? tab : "about";
  const entries = (book.contents ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
  const language = t(`shopStore.browse.lang.${book.language}`);

  return (
    <section aria-label={t("shopStore.book.tabs.about")} className="grid gap-5">
      <Tabs tabs={tabs} value={current} onChange={(value) => setTab(value as TabKey)} ariaLabel={t("shopStore.book.tabs.about")} wrap />

      {current === "about" ? (
        book.description ? (
          <RichTextView value={book.description} className="max-w-prose" />
        ) : (
          <p className="text-body text-muted">{t("shopStore.book.noDescription")}</p>
        )
      ) : null}

      {current === "details" ? (
        <dl className="max-w-2xl">
          {book.category ? (
            <Row label={t("shopStore.book.subject")}>
              <Link href={`/books/browse?category=${book.category.id}`} className="text-text-accent underline-offset-4 hover:underline">
                {titleOf(book.category, locale)}
              </Link>
            </Row>
          ) : null}
          {book.tags.length > 0 ? (
            <Row label={t("shopStore.book.tags")}>{book.tags.map((tag) => titleOf(tag, locale)).join(", ")}</Row>
          ) : null}
          {book.publisher ? <Row label={t("shopStore.book.publisher")}>{book.publisher}</Row> : null}
          <Row label={t("shopStore.book.language")}>{language}</Row>
          {book.edition ? <Row label={t("shopStore.book.edition")}>{book.edition}</Row> : null}
          {book.publishedYear ? <Row label={t("shopStore.book.year")}>{formatNumber(book.publishedYear, locale).replace(/,/g, "")}</Row> : null}
          {book.pages ? <Row label={t("shopStore.book.pages")}>{formatNumber(book.pages, locale)}</Row> : null}
          {book.updatedUpto ? <Row label={t("shopStore.book.updatedUpto")}>{book.updatedUpto}</Row> : null}
          {book.isbn ? <Row label={t("shopStore.book.isbn")}>{book.isbn}</Row> : null}
        </dl>
      ) : null}

      {current === "contents" ? (
        entries.length > 0 ? (
          <ol className="max-w-2xl list-decimal ps-6 text-body text-text">
            {entries.map((entry, index) => (
              <li key={`${index}-${entry}`} className="py-1">
                {entry}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-body text-muted">{t("shopStore.book.noContents")}</p>
        )
      ) : null}

      {current === "reviews" ? <BookReviews bookId={book.id} /> : null}
    </section>
  );
}
