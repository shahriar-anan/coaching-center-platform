# Agent W1: public bookstore pages (web)

Worktree `F:\cc-wt\shop-w1`, branch `shop/w1-store`. Web only. Read README.md, PLAN.md section 3 (3.1–3.4, 3.6) and 8, and
contracts.md sections 1–4 first. Look at the kit in `web/src/components/shop/kit/` and at the screenshots described in PLAN.md
section 8 before designing anything.

## Files you own
- `web/src/components/shop/store/**` (the stubs are yours: keep their exported names and props)
- `web/src/lib/api/shop/store.ts` (TanStack Query hooks for contracts 3.1, B's routes only)
- `web/src/i18n/messages/{en,bn}/shopStore.ts`
- `web/tests/shop-w1/**`
- `docs/bookstore/orchestration/progress/w1.md`

## Use, do not change
- The kit; `lib/api/shop/{types,keys,client}.ts`; `lib/shop/cart.ts`; `shopCommon` / `shopErrors` messages; the UI kit `components/ui/*`.
- W2's stubs in `components/shop/buy/`: `AddToCart`, `WishlistHeart`, `NotifyMe`, `BookReviews`. Render them with their props; W2 fills
  them in.
- The page files in `app/(site)/books/**`, which already render your components.

## Stubs you fill
| File | Export | Page |
|---|---|---|
| `store-home.tsx` | `StoreHome` | `/books` |
| `browse-page.tsx` | `BrowsePage` | `/books/browse` |
| `book-page.tsx` | `BookPage({ id })` | `/books/<id>` |
| `writer-page.tsx` | `WriterPage({ id })` | `/books/writers/<id>` |
| `set-page.tsx` | `SetPage({ id })` | `/books/sets/<id>` |
| `home-row.tsx` | `BookstoreHomeRow` | main homepage row (hidden unless `ShopInfo`/home says it's on) |

## Steps (commit after each)

1. **Hooks and messages.**
   - `store.ts`: `useShopHome`, `useBooks(filters)` (infinite, 24 a page), `useSuggest(q)` (debounced 250 ms, at least 2 characters), `useBook`, `useRelated`, `useWriter`, `useSet`, `useShopCategories`, `useShopTags`, `useShopInfo`. Keys from `keys.ts`.
   - Messages: en and bn, natural Bangla.
   - Commit.
2. **Bookstore home** (PLAN 3.1):
   - The banner carousel: manual arrows and dots, a 7 s advance that pauses on hover or focus and never runs under `prefers-reduced-motion`. With no banners, the band fallback shows.
   - The delivery strip; category tiles; "Useful for" chips; sections as `ShelfRow`; a `SearchBox` with suggestions (keyboard: arrows, Enter, Esc; `role="combobox"`).
   - Skeletons while loading.
   - Commit.
3. **Browse** (PLAN 3.2):
   - All filters live in the address (`useSearchParams` + `router.replace`, no scroll jump). Desktop has a side column; phones get a `Sheet` with "Show N books".
   - Chips for the filters in use, "Clear all", the count, sort, and "Load more".
   - With no results: "Did you mean", then categories and best sellers.
   - Commit.
4. **Book page** (PLAN 3.3):
   - Three columns on desktop; the gallery with thumbnails; "Look inside" opens the existing PDF viewer (find it with `grep -r "PdfViewer" web/src/components`) on `/api/v1/public/shop/books/{id}/sample`.
   - The buy card renders `AddToCart` (variant `page`) or `NotifyMe` when not buyable, plus `WishlistHeart`. Share uses `navigator.share`, falling back to copying the link.
   - Tabs: About, Details, Contents, Reviews (renders `BookReviews`).
   - Shelves from `useRelated`, and Recently viewed (local storage, last 12 ids, this book excluded, fetched as cards from the browse hook with ids… if the API has no ids filter, keep the cards themselves in local storage).
   - On phones, a fixed bottom bar with `AddToCart` variant `bar`.
   - Page `<title>`: put a `metadata`-free client title update as other client pages do.
   - Commit.
5. **Writer and set pages; home row** (PLAN 3.4, 3.6). Commit.
6. **Tests** (`web/tests/shop-w1/`, vitest + Testing Library, mocking fetch as neighbouring tests do; look at `web/tests/content/`):
   - filters ↔ address round trip;
   - the carousel does not advance under reduced motion;
   - the price display on a sale card;
   - the "Did you mean" link;
   - the book page shows `NotifyMe` when out of stock.
   - Run `npx vitest run tests/shop-w1`, then tsc and eslint. Commit.

## Design notes
- Covers are 2:3 through `BookCover`; never stretch a picture.
- The buy card has the gold top edge used on the course buy card (find its class in `components/courses`).
- Keep section headings in Plus Jakarta Sans as other bands do.
- Check 390 px, dark, and Bangla by reading your own layout code carefully: you have no browser. The orchestrator takes screenshots at gate 2.
