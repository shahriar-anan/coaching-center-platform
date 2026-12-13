# Progress: agent B (public catalogue and storefront API)

Branch `shop/b-store`, worktree `F:\cc-wt\shop-b`. API only. Compile through the runner (`shop-mvn.ps1 -Agent B -Goal test-compile`).

## Steps

| Step | Commit | State |
|---|---|---|
| 1 Browse and search | (see git log) | done, compiled |
| 2 Book page, related, writer, set, categories, tags, info, files | | |
| 3 Storefront sections and banners | | |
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

## Needs orchestrator

- Dates for sections and banners: the contract gives `startsAt` / `endsAt` as strings with no format. B reads and writes them as
  Dhaka days `YYYY-MM-DD`, both inclusive, and stores them as Dhaka 00:00 (start) and 23:59:59 (end). The brief says "dates hold
  today (Dhaka)", which this matches.
- `SetCard.listTotal` is the sum of the books' **shown** (single) prices, as the plan says ("set price against the sum of single
  prices"). `save` is `max(0, listTotal - price)`. C's quote uses "list" for sets; the two should agree. Please check.
- `writers` in suggestions uses English names only.
