# Agent A progress: catalogue admin API

Worktree `F:\cc-wt\shop-a`, branch `shop/a-catalog`. Brief: [../a-catalog.md](../a-catalog.md).

## Steps
- [x] 1. Categories, tags, writers and publishers (service, controller). Compiled with the runner (test-compile, exit 0).
- [ ] 2. Books
- [ ] 3. Files
- [ ] 4. Stock
- [ ] 5. Bulk, CSV export and import
- [ ] 6. Sets
- [ ] 7. Discounts
- [ ] 8. Tests (compiled only; not run)

## Done in step 1
- `catalog/ShopTaxonomyService` (categories and tags, one service with a `Kind` enum), `ShopTaxonomyController`.
- `catalog/ShopWriterService` (writers, publisher suggestions), `ShopWriterController`.
- `catalog/CatalogSupport` (shared limits, `like` pattern helper).

## Needs orchestrator
- Contract 4 `BookInput.stockQty` says a count starts with a `RECEIVED` move, but the brief says `START` and `ShopStock.move` only
  starts a count with `START` (a `RECEIVED` move on a book with no count is a no-op). Using `START`.
- Contract 2: no error key for "too many pictures" (6 max) or for "manual in stock on a counted book". Using 400 validation
  for both (not a shop refusal).
- Contract 2: `notCounted` text says "turn counting on first". Used only where the brief says it, for adjust.
