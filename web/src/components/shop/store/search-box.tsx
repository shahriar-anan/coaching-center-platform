"use client";

import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { BookCover } from "@/components/shop/kit/book-cover";
import { titleOf, writerName } from "@/components/shop/kit/shop-text";
import { cn } from "@/components/ui/cn";
import { useLocale } from "@/i18n/locale-context";
import { bookParams, useSuggest } from "@/lib/api/shop/store";
import type { Suggestions } from "@/lib/api/shop/types";

/** One line the list can select: a book, a writer or a subject. `href` is where it leads. */
type Option = { key: string; href: string; label: string; kind: "book" | "other"; cover?: string | null; detail?: string };

function optionsOf(data: Suggestions | undefined, locale: "en" | "bn"): Option[] {
  if (!data) return [];
  return [
    ...data.books.map((book): Option => ({
      key: `book-${book.id}`,
      href: `/books/${book.id}`,
      label: book.title,
      kind: "book",
      cover: book.coverUrl,
      detail: book.writers,
    })),
    ...data.writers.map((writer): Option => ({
      key: `writer-${writer.id}`,
      href: `/books/writers/${writer.id}`,
      label: writerName(writer, locale),
      kind: "other",
    })),
    ...data.categories.map((category): Option => ({
      key: `category-${category.id}`,
      href: `/books/browse?${bookParams({ category: [category.id] }).toString()}`,
      label: titleOf(category, locale),
      kind: "other",
    })),
  ];
}

/**
 * The bookstore search: type two letters or more and books, writers and subjects are suggested. Arrow keys move through them, Enter opens
 * the highlighted one or searches for the text, and Escape closes the list. It is a combobox with a listbox, as the ARIA pattern asks.
 */
export function SearchBox({ initialQuery = "", className }: { initialQuery?: string; className?: string }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const listId = useId();
  const [text, setText] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const suggest = useSuggest(text);
  const query = text.trim();
  const options = query.length >= 2 ? optionsOf(suggest.data, locale) : [];
  const showList = open && query.length >= 2;
  const searchHref = `/books/browse?${bookParams({ q: query }).toString()}`;

  function go(href: string) {
    setOpen(false);
    setActive(-1);
    router.push(href);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (query.length === 0) return;
    const chosen = options[active];
    go(chosen ? chosen.href : searchHref);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
      return;
    }
    if (!showList) return;
    const last = options.length; // the final row is "see all results"
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => (current + 1) % (last + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => (current <= 0 ? last : current - 1));
    }
  }

  const activeId = active >= 0 ? `${listId}-${active}` : undefined;

  return (
    <div className={cn("relative", className)}>
      <form role="search" onSubmit={submit} className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute start-3.5 top-1/2 size-5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          role="combobox"
          aria-label={t("shopStore.search.label")}
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={activeId}
          placeholder={t("shopStore.search.placeholder")}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className="min-h-12 w-full rounded-control border border-border-control bg-card ps-11 pe-4 text-body text-text placeholder:text-muted [&::-webkit-search-cancel-button]:hidden fx-transition focus:border-accent focus:outline-none"
        />
      </form>

      {showList ? (
        <div className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-card border border-border bg-card shadow-elev-2">
          <ul id={listId} role="listbox" aria-label={t("shopStore.search.listLabel")} className="max-h-96 overflow-y-auto p-1">
            {options.map((option, index) => (
              <li
                key={option.key}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => go(option.href)}
                onMouseEnter={() => setActive(index)}
                className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-control p-2", index === active ? "bg-accent/10" : "hover:bg-bg")}
              >
                {option.kind === "book" ? (
                  <span className="w-9 shrink-0">
                    <BookCover src={option.cover} title={option.label} className="rounded-sm" />
                  </span>
                ) : null}
                <span className="grid min-w-0 gap-0.5">
                  <span className="truncate text-label font-semibold text-text">{option.label}</span>
                  {option.detail ? <span className="truncate text-meta text-muted">{option.detail}</span> : null}
                </span>
              </li>
            ))}
            {query.length >= 2 ? (
              <li
                id={`${listId}-${options.length}`}
                role="option"
                aria-selected={active === options.length}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => go(searchHref)}
                onMouseEnter={() => setActive(options.length)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center rounded-control p-2 text-label font-semibold text-text-accent",
                  active === options.length ? "bg-accent/10" : "hover:bg-bg",
                )}
              >
                {t("shopStore.search.seeAllResults", { query })}
              </li>
            ) : null}
          </ul>
          {!suggest.isPending && options.length === 0 && !suggest.isError ? (
            <p className="px-3 pb-3 text-meta text-muted">{t("shopStore.search.noMatch", { query })}</p>
          ) : null}
          {suggest.isError ? <p className="px-3 pb-3 text-meta text-danger">{t("shopCommon.loadFailed")}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
