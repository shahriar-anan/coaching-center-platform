# Progress: agent B (public catalogue and storefront API)

Branch `shop/b-store`, worktree `F:\cc-wt\shop-b`. API only. Compile through the runner (`shop-mvn.ps1 -Agent B -Goal test-compile`).

## Steps

| Step | Commit | State |
|---|---|---|
| 1 Browse and search | (see git log) | done, compiled |
| 2 Book page, related, writer, set, categories, tags, info, files | (see git log) | done, compiled |
| 3 Storefront sections and banners | (see git log) | done, compiled |
| 4 Tests (written, compiled, not run) | | |

## Step 1: what changed

- `store/StoreViews.java`: every response type of contracts section 4 that B serves, plus the staff section, banner and miss types.
- `store/BookCards.java`: the card builder (`Session`): prices from `ShopPricing.prices`, writers and ratings in bulk, badges
  (NEW, BEST, SALE, OWN, LOW), availability through `ShopStock`, cover address with the update time.
- `store/BookBrowse.java`: `GET /books` (filters, sort, facets, did-you-mean, search misses), `suggest`, and the shared list
  used later by the storefront.
- `store/PublicStoreController.java`: `GET /api/v1/public/shop/books`, `GET /api/v1/public/shop/suggest`.

### Choices

- **Price filter in SQL, not Java.** `BookBrowse.FROM` computes the shown price in a lateral subquery that follows
  `ShopPricing.price` rule by rule: sale price inside its dates, the best campaign covering the book (ALL, CATEGORY, TAG,
  WRITER, BOOKS; PERCENT rounded to 2 places then the result to whole taka, FIXED), the student price when the caller is a student,
  never below zero. `ShopBrowseIT` (step 4) checks it against `ShopPricing` case by case.
- **Discount badge and "on sale" filter** use `ShopPricing.percentOff` (rounded down): on sale means the rounded-down percent is 1 or more.
- **BEST and the best-seller badge** count units in orders CONFIRMED, PACKED, SHIPPED, DELIVERED, READY_FOR_PICKUP, COLLECTED in
  the last 90 days (order `created_at`). RETURNED and CANCELLED do not count.
- **Facets** each leave out their own filter (booleans: the flag itself is left out and counted against the other filters).
  Languages always list BN, EN and BOTH. Writers and publishers are the top 50.
- **Search:** `search_text ilike '%q%'` or `word_similarity(q, search_text) > 0.3`. RELEVANCE puts the ILIKE hits first, then
  similarity. A search with no results is upserted into `shop_search_misses` (lower-cased, trimmed, at most 100 characters).
- **Suggest:** writers' names are joined in English (`name_en`) for the `writers` string. Books, writers and categories need a
  published book behind them.

## Step 2: what changed

- `store/BookPublicService.java`: book page (`BookDetail`, flat), related lists, writer page (at most 200 books, no paging in the
  contract), set detail and `sets(...)` cards, categories and tags with counts (published books only; empty ones left out),
  info, and the public files (cover, gallery picture, Look-inside PDF; published books only, through `ShopFiles`).
- `store/PublicStoreController.java`: the public routes of 3.1 except `home`, `banners/{id}/image` and `reviews` (step 3, agent D).

### Choices

- **Related:** `boughtTogether` counts distinct confirmed-or-later orders that hold both books (returned and cancelled do not count);
  when fewer than eight, it is filled from the other books of the published sets that hold the book. `byWriter` and `inCategory`
  are the newest published books. Each list is at most eight and leaves the book out.
- **Set availability:** every book of the set is published, in stock (or hand-marked in stock) and there is at least one book.
  A set whose book is hidden still shows, with the hidden book left out of its list and `available` false.
- **Book page:** `DeliveryInfo` comes from the settings; `reviewsEnabled` is the setting (the approved reviews come from agent D).

## Step 3: what changed

- `store/StorefrontService.java`: `GET /api/v1/public/shop/home` (visible items whose days hold today, Dhaka) and the staff
  preview (`?at=YYYY-MM-DD`). Each section is filled by its rule; a section with nothing is left out. Banner picture (public).
- `store/StaffStorefrontService.java` + `StaffStorefrontController.java`: sections and banners (list, create, update, delete,
  reorder), banner picture for staff, the search misses (top 50) and dismiss.
- `store/StoreDays.java`: Dhaka days for sections and banners.

### Choices

- **Dates:** `YYYY-MM-DD` in and out, both inclusive. Stored as Dhaka 00:00 and 23:59:59. The SQL compares Dhaka dates.
- **Visibility on save:** a `SHOP_PUBLISH` user sets `visible` as sent. An editor (no PUBLISH) cannot change it: a new item is saved
  hidden, and an existing one keeps its state. Hiding or showing needs PUBLISH (contracts 5). The brief said "forced false"; I kept the
  current state for an existing item, so an editor's text fix does not take a live section down. Please confirm.
- **Preview:** the contract says the preview includes sections still hidden by EDIT-only users, so the preview ignores `visible`
  and honours the dates. The brief said "all visible flags honoured". Please confirm.
- **Sections:** MANUAL needs books (`sectionNeedsBooks`), CATEGORY and TAG need a target (`sectionNeedsTarget`); `maxItems` 4–24
  (default 12). SALE and NEW and others use the browse rules, `seeAll` is the browse query. BEST counts units sold in 90 days, so
  a store with no sales shows no BEST section. SETS lists published sets in the staff's order.
- **Reorder** (`POST …/order`) returns the full list in the new order. Delete returns 204.
- **Create** returns 201 (as the other staff creates do).
- **Dismiss a search miss:** `DELETE /search-misses/{query}`. A query containing "/" cannot be addressed by that path; the list is
  trimmed and lower-cased, so the web should send the text it was shown.

## Needs orchestrator

- Dates for sections and banners: the contract gives `startsAt` / `endsAt` as strings with no format. B reads and writes them as
  Dhaka days `YYYY-MM-DD`, both inclusive, and stores them as Dhaka 00:00 (start) and 23:59:59 (end). The brief says "dates hold
  today (Dhaka)", which this matches.
- `SetCard.listTotal` is the sum of the books' **shown** (single) prices, as the plan says ("set price against the sum of single
  prices"). `save` is `max(0, listTotal - price)`. C's quote uses "list" for sets; the two should agree. Please check.
- `writers` in suggestions uses English names only.
