# Agent A progress: catalogue admin API

Worktree `F:\cc-wt\shop-a`, branch `shop/a-catalog`. Brief: [../a-catalog.md](../a-catalog.md).

## Steps
- [x] 1. Categories, tags, writers and publishers (service, controller). Compiled with the runner (test-compile, exit 0).
- [x] 2. Books: list, get, create, update, publish, hide, delete, duplicate. Compiled (exit 0). Commit: see git log.
- [x] 3. Files: cover, gallery (max 6, ordered) and sample PDF through ShopFiles. Compiled (exit 0).
- [x] 4. Stock: moves, adjust (ORDERS), manual flag (ORDERS), low list, alert counts. Compiled (exit 0).
- [x] 5. Bulk (per-action permission, one audit row per changed book), CSV export and CSV import (preview token, commit). Compiled (exit 0).
- [x] 6. Sets: CRUD, publish (two live books, all published), hide, delete. Compiled (exit 0). SetInput is my shape (contract names no input).
- [x] 7. Discounts: CRUD (MONEY), value and dates checks, covered count (published books, running campaigns only). Compiled (exit 0).
- [x] 8. Tests: ShopCatalogStaffIT, ShopStockIT, ShopImportIT, ShopDiscountIT, and the AuditLogIT `// SHOP-A` route block. Compiled (test-compile, exit 0). NOT run (brief: no API tests).

## Done in step 1
- `catalog/ShopTaxonomyService` (categories and tags, one service with a `Kind` enum), `ShopTaxonomyController`.
- `catalog/ShopWriterService` (writers, publisher suggestions), `ShopWriterController`.
- `catalog/CatalogSupport` (shared limits, `like` pattern helper).

## Done in step 2
- `catalog/ShopBookQueries` (list rows with filters and paging, detail, price and availability, `sold30`), `ShopBookService`
  (validation, create, update, publish, hide, delete, duplicate), `ShopBookController`, `StaffPage`, `CatalogSupport` (dates, taka, ISBN).
- Decisions in step 2 (see doubts below): sale and campaign dates (a day means the start of that day in Dhaka for a start, its last
  moment for an end); a published book's edit needs PUBLISH and a price change needs MONEY; restock is called when a book becomes
  buyable (publish, count from zero, manual in); delete keeps files (orders show covers); duplicate leaves out the ISBN and the files.

## Doubts (for the final report)
- `sold30` counts CONFIRMED, PACKED, SHIPPED, DELIVERED, READY_FOR_PICKUP, COLLECTED from `shop_orders.created_at` in the last 30 days
  (no confirmed-at column exists).
- Dates: BookInput sale dates accept `YYYY-MM-DD` or ISO instant; output is ISO instant (UTC).
- ISBN: digits only after removing dashes and spaces (no trailing X for ISBN-10).
- Sets: `SetInput` is my own shape (titleEn, titleBn, descriptionEn, descriptionBn, price, bookIds). A price change on a published set needs MONEY (my reading).
- Bulk PUBLISH, HIDE and SALE_PERCENT skip ineligible books silently (contract gives no refused list).
- CSV import: comma separator only; one error message per row (the first error found).
- Import update of a published book applies the PUBLISH and MONEY checks; a 403 fails the whole commit.
- Duplicate leaves out the ISBN and copies no files. Delete keeps files.
- Cover, gallery and sample changes need EDIT only (per contract), also on published books.
- Discount "covered" count counts only PUBLISHED books.
- Stock move `orderNo` is `shop_orders.order_code`; `byName` is `users.full_name`.
- Tests were compiled but not run. Assertions cover the paths listed in the step 8 test notes above.

## Needs orchestrator
- Contract 4 `BookInput.stockQty` says a count starts with a `RECEIVED` move, but the brief says `START` and `ShopStock.move` only
  starts a count with `START` (a `RECEIVED` move on a book with no count is a no-op). Using `START`.
- Contract 2: no error key for "too many pictures" (6 max) or for "manual in stock on a counted book". Using 400 validation
  for both (not a shop refusal).
- Contract 2: `notCounted` text says "turn counting on first". Used only where the brief says it, for adjust.
