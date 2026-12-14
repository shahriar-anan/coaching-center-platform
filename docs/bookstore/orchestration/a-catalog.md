# Agent A: catalogue admin API

Worktree `F:\cc-wt\shop-a`, branch `shop/a-catalog`. API only. Read README.md (rules), contracts.md sections 1–7 (mainly 3.3, 4, 6)
first.

## Files you own
- `api/src/main/java/com/coachingcenter/api/shop/catalog/**` (new)
- `api/src/test/java/com/coachingcenter/api/shop/catalog/**` (new ITs; written, not run)
- `api/src/test/java/com/coachingcenter/api/common/audit/AuditLogIT.java`: one block of your routes marked `// SHOP-A`, placed after the `// SHOP-FOUNDATION` block
- `docs/bookstore/orchestration/progress/a.md`

## Use, do not change
`shop/ShopAccess`, `ShopErrors`, `ShopPricing`, `ShopStock`, `ShopSearchText`, `ShopSettings`, `ShopFiles`, `ShopRestock`,
`ShopTestData`; `common/audit/AuditRecorder`; `exams/RichTextSanitizer` (book description). Pattern to copy: `site/content/BlogStaffService`
and `MaterialStaffService` (JdbcTemplate, records, permission checks, audit, file handling), `site/content/BlogStaffController`.

## Steps (commit after each)

1. **Categories, tags and writers.**
   - Services and controllers for contracts 3.3: categories, tags, writers and publishers.
   - Rules:
     - bilingual titles, both required, at most 200 characters;
     - `position` order via `/order`;
     - delete refuses `categoryInUse` / `tagInUse` / `writerInUse` while any book that isn't deleted uses it;
     - `books` counts exclude deleted books.
   - A writer rename calls `ShopSearchText.refresh` for each of the writer's books.
   - Audit: `SHOP_CATEGORY_CREATED|UPDATED|DELETED|ORDERED`, `SHOP_TAG_…`, `SHOP_WRITER_…`.
   - Commit: "Bookstore API: categories, useful-for tags and writers".
2. **Books.**
   - List, get, create, update, publish, hide, delete, duplicate (contracts 3.3, shapes `StaffBookRow`, `StaffBook`, `BookInput`).
   - **Validation:**
     - title required, at most 300 characters; subtitle at most 300;
     - `listPrice` > 0 to publish, else `publishNeedsPrice`;
     - a category is needed to publish, else `publishNeedsCategory`;
     - `salePrice` < `listPrice` (`salePriceTooHigh`), and the sale start is before its end (`saleDates`);
     - `studentPrice` < `listPrice` (`salePriceTooHigh`);
     - year between 1900 and next year; pages 1–5000; ISBN 10 or 13 digits after removing dashes and spaces;
     - `aliases` at most 1000 characters; `contents` at most 10000; `description` cleaned by `RichTextSanitizer`.
   - **Writers and tags:** writers in the given order (`shop_book_writers.position`); tags as a set.
   - **Stock:**
     - `stockCounted` false sets `stock_qty` null.
     - Turning the count on with `stockQty` n adds a `START` move (`ShopStock.move` with reason START).
     - While counted, `stockQty` in the input is ignored; changes go through step 4.
   - **Permissions:** editing a published book needs PUBLISH, and changing its prices needs MONEY (`ShopAccess`).
   - Call `ShopSearchText.refresh(id)` after every save. Publishing an in-stock book calls `ShopRestock.bookAvailable(id)`.
   - **The row and detail** carry `price` from `ShopPricing` (context with no user), `availability` from `ShopStock`, `sold30` (units in orders with status CONFIRMED and later, in the last 30 days, from `shop_order_items` joined to `shop_orders`), and `writers` as names joined by ", " (English, or Bangla when English is blank).
   - Audit: `SHOP_BOOK_CREATED|UPDATED|PUBLISHED|HIDDEN|DELETED|DUPLICATED`.
   - Commit: "Bookstore API: books".
3. **Files.**
   - Cover, gallery images (at most 6, ordered) and sample PDF, through `ShopFiles`: images up to 8 MB in, re-encoded; PDF up to 30 MB with the view copy.
   - Staff GETs serve drafts too. Replacing or removing deletes the old file after commit, as `BlogStaffService.setCover` does.
   - Audit: `SHOP_BOOK_COVER_CHANGED`, `SHOP_BOOK_IMAGES_CHANGED`, `SHOP_BOOK_SAMPLE_CHANGED`.
   - Commit: "Bookstore API: covers, pictures and Look inside PDF".
4. **Stock.**
   - Moves list, adjust, manual flag, low list and alert waiting counts (from `shop_stock_alerts` where `notified_at` is null).
   - Adjust refuses `notCounted` for books without a count, and `stockBelowZero`.
   - Audit: `SHOP_STOCK_ADJUSTED`, `SHOP_STOCK_MANUAL_CHANGED`.
   - Commit: "Bookstore API: stock".
5. **Bulk, CSV export and import.**
   - Bulk actions as contracts 3.3, each with its own permission check and one audit row per book (`SHOP_BOOK_BULK_<ACTION>`).
   - **CSV export:** columns of contracts 6, UTF-8 with BOM. Guard text cells that start with `=`, `+`, `-` or `@` with a leading `'`, as the leaderboard CSV does (`exams/LiveExamLeaderboardService`).
   - **CSV import:**
     - preview parses (quoted fields, both `,` and `;` inside quotes), validates each row as `BookInput`, and resolves writers, categories and tags by name, marked to be created;
     - it keeps the parsed rows in memory under a random token for 30 minutes (a `ConcurrentHashMap` with expiry, at most 20 tokens), at most 2000 rows;
     - commit creates the missing writers, categories and tags, creates drafts or updates, and refreshes the search text;
     - commit refuses `importExpired` / `importHasErrors`;
     - audit `SHOP_BOOK_IMPORTED` once, with the count in the entity id field left as a new UUID of the run.
   - Commit: "Bookstore API: bulk actions and CSV import and export".
6. **Sets.**
   - CRUD and publish / hide / delete. A set needs at least 2 books to publish (`setTooFew`), all published (`setBookUnavailable`).
   - `listTotal` is the sum of list prices; `save` is `listTotal - price`; `available` is true when every book is buyable.
   - Audit `SHOP_SET_…`.
   - Commit: "Bookstore API: book sets".
7. **Discounts.**
   - CRUD of campaigns (contracts `Discount`): `value` 1–90 for PERCENT and > 0 for FIXED (`discountValue`); dates in order (`discountDates`); `targetId` required for CATEGORY, TAG and WRITER; `bookIds` for BOOKS.
   - `books` counts the books covered now.
   - Audit `SHOP_DISCOUNT_…`.
   - Commit: "Bookstore API: discount campaigns".
8. **Tests** (written, compiled, not run), in `shop/catalog/`, extending `PostgresIntegrationTest` like `site/content` ITs:
   - `ShopCatalogStaffIT`: create → publish refusals → publish; System Admin can't publish (403); price change on a published book by System Admin is 403; delete is soft.
   - `ShopStockIT`: start count, adjust, below zero refused, manual flag only without a count.
   - `ShopImportIT`: preview with one bad row refuses commit; a good file creates drafts and new writers.
   - `ShopDiscountIT`: validation and the covered count.
   - Add your routes to `AuditLogIT` in the `// SHOP-A` block.
   - Commit: "Bookstore API: catalogue tests".

Compile after every step: `shop-mvn.ps1 -Agent A -Goal test-compile`.

## Done
Final report as README rule 15.
