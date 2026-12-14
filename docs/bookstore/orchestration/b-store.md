# Agent B: public catalogue and storefront API

Worktree `F:\cc-wt\shop-b`, branch `shop/b-store`. API only. Read README.md, contracts.md (mainly 3.1, 3.4, 4, 6) first.

## Files you own
- `api/src/main/java/com/coachingcenter/api/shop/store/**` (new)
- `api/src/test/java/com/coachingcenter/api/shop/store/**` (new ITs; written, not run)
- `AuditLogIT.java`: your `// SHOP-B` block only
- `docs/bookstore/orchestration/progress/b.md`

## Use, do not change
`shop/ShopAccess`, `ShopErrors`, `ShopPricing`, `ShopStock`, `ShopSettings`, `ShopFiles`, `ShopTestData`. Patterns:
`site/content/BlogPublicService` (published-only SQL, paging), `BlogPublicController` (cache headers, caller from the token through
`ContentSupport.actor()`-style code: copy the small method, do not import it, it is package-private).

## Card building (shared by all your answers)
One `BookCards` component turns rows into `BookCard`:
- **Price:** `ShopPricing` with the caller's context, built once per request.
- **Availability:** `ShopStock`, with `stockLeft` only for LOW.
- **Badges:**
  - NEW when `published_at` is within `newDays`;
  - BEST when the book is among the top `bestCount` by units in orders CONFIRMED or later in the last 90 days;
  - SALE when `discountPercent` > 0;
  - OWN when `own`;
  - LOW when LOW.
- **Rating:** average and count of APPROVED reviews, only when reviews are on and shown on cards and the count > 0.
- **Writers** in order. `coverUrl` is `/api/v1/public/shop/books/{id}/cover?v=<updated_at millis>` or null.

Load writers, ratings and best-seller ids in bulk for the page (no query per card).

## Steps (commit after each)

1. **Browse and search.**
   - `GET /books` with every filter of contracts 3.1. Published, not deleted.
   - `min` / `max` apply to the **shown** price. Compute it in SQL with the same rule as `ShopPricing` (write one SQL expression helper and a test that compares it with `ShopPricing` for each case), or filter in Java after a wider SQL query when the result is at most 2000 books. Choose the SQL way if you can do it cleanly; note your choice in the progress file.
   - **Sort** as contracts. RELEVANCE uses an ILIKE hit first, then `word_similarity`.
   - **Facets:** counts for each facet with every other filter applied (the facet's own filter left out), as most stores do.
   - **Search misses:** with `q` and no results, upsert `shop_search_misses` (lower-cased, trimmed, at most 100 characters) and set `didYouMean` (contracts 6).
   - **Suggest** endpoint.
   - Commit: "Bookstore API: browse, filters and search".
2. **Book, related, writer, set, categories, tags, info and files.**
   - `BookDetail` (only published; the description is already clean); `sets` holds the published sets containing the book.
   - **Related:**
     - boughtTogether: books most often in the same orders (CONFIRMED or later), falling back to books from the same sets;
     - byWriter: other books by the same writers;
     - inCategory: the newest in the same category.
   - File GETs for the public: published only, `Cache-Control: public, max-age=3600`.
   - Commit: "Bookstore API: book page, writers, sets and files".
3. **Storefront.**
   - Sections and banners for the staff (contracts 3.4). Visible-on-save needs PUBLISH; otherwise force `visible` false.
   - A MANUAL section needs at least one book (`sectionNeedsBooks`). CATEGORY and TAG need a target (`sectionNeedsTarget`). `maxItems` is 4–24 (default 12).
   - Banner image through `ShopFiles` (a wide image, up to 8 MB in). `linkUrl` must start with `/` or `https://`.
   - **Public home:** visible items whose dates hold today (Dhaka). Each section filled by its rule:
     - NEW: by `published_at` desc;
     - BEST: by units sold in 90 days;
     - SALE: discount desc;
     - OWN; CATEGORY; TAG; MANUAL in its order; SETS: published sets.
     - A section with no books is left out.
     - `seeAll` is the browse query (`sort=NEWEST`, `sort=BEST`, `sale=true`, `own=true`, `category=<id>`, `tag=<id>`; none for MANUAL and SETS).
   - `categories` and `tags` with counts; `info` from settings.
   - **Staff preview** for a date (all visible flags honoured, as the public would see it on that date).
   - Search misses list and dismiss.
   - Audit: `SHOP_SECTION_CREATED|UPDATED|DELETED|ORDERED`, `SHOP_BANNER_…`, `SHOP_SEARCH_MISS_DISMISSED`.
   - Commit: "Bookstore API: storefront sections and banners".
4. **Tests** (written, compiled, not run):
   - `ShopBrowseIT`: filters, facet counts, price range on sale prices, sort, a typo found by similarity, a miss logged.
   - `ShopBookPageIT`: draft is 404, related lists.
   - `ShopStorefrontIT`: EDIT-only user can't make visible; dates; automatic sections filled; empty sections left out.
   - Add your routes to `AuditLogIT` (`// SHOP-B`).
   - Commit: "Bookstore API: storefront and browse tests".

Compile after every step: `shop-mvn.ps1 -Agent B -Goal test-compile`.
