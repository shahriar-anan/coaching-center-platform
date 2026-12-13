"use client";

import Link from "next/link";
import { BookCard } from "@/components/shop/kit/book-card";
import { titleOf } from "@/components/shop/kit/shop-text";
import { SEE_ALL_LINK, Section } from "@/components/student/landing/section";
import { useLocale } from "@/i18n/locale-context";
import { useShopHome } from "@/lib/api/shop/store";

const ROW_LIMIT = 4;

/**
 * The bookstore row on the main homepage. Shown only when the admin switched it on in the bookstore settings; it takes the
 * chosen storefront section, else the first one that has books. It stays silent while loading and on an error.
 */
export function BookstoreHomeRow() {
  const { t, locale } = useLocale();
  const home = useShopHome();
  const data = home.data;
  if (!data?.info.homepageRow) return null;
  const withBooks = data.sections.filter((section) => (section.books ?? []).length > 0);
  const section = withBooks.find((item) => item.id === data.info.homepageSectionId) ?? withBooks[0];
  if (!section) return null;

  return (
    <Section
      id="landing-books"
      title={t("shopStore.homeRow.title")}
      subtitle={`${titleOf(section, locale)} · ${t("shopStore.homeRow.subtitle")}`}
      action={
        <Link href="/books" className={SEE_ALL_LINK}>
          {t("shopStore.homeRow.seeAll")}
        </Link>
      }
    >
      <ul className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4">
        {(section.books ?? []).slice(0, ROW_LIMIT).map((book) => (
          <li key={book.id} className="min-w-0">
            <BookCard book={book} />
          </li>
        ))}
      </ul>
    </Section>
  );
}
