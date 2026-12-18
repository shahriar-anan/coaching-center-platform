# Report E: offline sales in the overview, stock history and Finance (stage M4)

Branch `feat/sl-e`, worktree `F:\cc-wt\sl-e`. Based on `94c0f7ec` (agents A and B merged, V123 present).

## Files changed

### API (`api/src/main/java/com/coachingcenter/api/...`)
- `shop/orders/ShopOverview.java`: new `Sales offlineSales` after `sales`; `Sales` JavaDoc updated (offline `orders` = number of sales).
- `shop/orders/ShopOverviews.java`:
  - new `offlinePeriod(LocalDate)` (non-void offline sales, total and count);
  - `overview()` builds `offline` for today, 7 and 30 days and passes it as the second argument;
  - `books(Instant, LocalDate)` now adds offline copies (book lines and set lines through `shop_set_books`) to `sold30`. Top sellers use `sold30`, so they include them;
  - class and method JavaDoc updated.
- `shop/catalog/ShopStockService.java`: `StockMove` gets `offlineSaleId` and `offlineSaleCode` after `orderNo`. The moves query selects `m.offline_sale_id, os.sale_code` with `left join shop_offline_sales os`. `move(rs)` reads both. The only `new StockMove(` in `api/src/main/java` is this mapper.
- `finance/FinanceService.java`:
  - constant `OFFLINE_BOOK_SALES` after `BOOK_REFUNDS`;
  - added to `ALL` after `BOOK_SALES`;
  - new `BOOK_PARTS` entry (one date predicate, two placeholders, void and zero totals left out);
  - JavaDoc of `BOOK_PARTS` updated to mention offline sales.
  - `direction()` needed no change (INCOME by default).

### Web (`web/src/...`)
- `lib/api/shop/types.ts`: `Overview.offlineSales`; `StockMove.reason` adds `OFFLINE_SALE` and `OFFLINE_VOID`; `StockMove.offlineSaleId` and `offlineSaleCode` after `orderNo`.
- `components/shop/admin/orders/overview-page.tsx`:
  - `SalesCards` shows the total (online plus offline), the `split` line and the `counts` line;
  - `SalesBars` (the chart panel) uses the same total per period;
  - a small "Offline Sales" link to `/staff/bookstore/offline-sales` under the cards;
  - helper `periodTotal`.
- `components/shop/admin/catalog/stock-page.tsx`: `REASON_KEY` adds `OFFLINE_SALE` and `OFFLINE_VOID`; the reason cell shows the sale code as a `Link` to `/staff/bookstore/offline-sales/${offlineSaleId}` when both are set. Added `import Link from "next/link"`.
- `lib/api/exam/finance.ts`: `FINANCE_SOURCES`, `INCOME_SOURCES` and `BOOK_SOURCES` include `OFFLINE_BOOK_SALES`.
- `components/staff/finance/finance-theme.tsx`: `--fin-src-13` in all three blocks (`#7a5c99` light, `#b59ad6` both dark); `SOURCE_COLOR.OFFLINE_BOOK_SALES`.
- `components/staff/finance/finance-entries-page.tsx`: `books` group is `["BOOK_SALES", "OFFLINE_BOOK_SALES", "BOOK_REFUNDS"]`.

### i18n (`web/src/i18n/messages/...`)
- `en/finance.ts`, `bn/finance.ts`: `OFFLINE_BOOK_SALES` next to `BOOK_SALES` (the `source` object; there is only one such object in each file).
- `en/shopAdmin.ts`, `bn/shopAdmin.ts`: `overview.sales.split`, `overview.sales.counts`, `overview.offlineLink`. `overview.sales.orders` kept.
- `en/shopCatalogAdmin.ts`, `bn/shopCatalogAdmin.ts`: `reasonOfflineSale`, `reasonOfflineVoid` after `reasonReturn`.

## Places where `OFFLINE_BOOK_SALES` was added
- `FinanceService.java`: constant, `ALL`, `BOOK_PARTS`. No other switch, list or map of sources in the API. `grep BOOK_SALES api/src/main/java` only hits this file.
- `web/src/lib/api/exam/finance.ts`: `FINANCE_SOURCES`, `INCOME_SOURCES`, `BOOK_SOURCES`.
- `finance-theme.tsx`: `SOURCE_COLOR` (this was the only `Record<FinanceSource, ...>` that `tsc` flagged).
- `finance-entries-page.tsx`: `STREAM_GROUPS` `books`.
- Not edited: `finance-chart.tsx`, `finance-filter-bar.tsx`, `finance-model.ts`, `finance-page.tsx` use `INCOME_SOURCES`, `EXPENSE_SOURCES` or `FINANCE_SOURCES` generically; `tsc` raised nothing for them.
- The accounting module and controllers do not list finance sources (no `BOOK_SALES` hits outside `FinanceService.java`).

## Deviations from the brief
1. **Stock history has no order number column.** The brief says to copy how the order number is shown, but `stock-page.tsx` never shows `orderNo` (grep finds nothing). I put the sale code under the reason label in the Reason cell, as a link. Easy to move to the Note column if preferred.
2. Nothing else left the brief.

## Checks run
- `cd api && ./mvnw -q -o compile`: no output, exit 0.
- `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`: the only lines left are continuation lines of 11 errors, all in `web/tests/...` files (`homepage-video`, `mcq-paper`, `reviews`, `s1-b`, `shop-w1`, `stu-lms`, `ws4`). None is in a file I changed. I did not check whether these exist on the base commit.
- `npx eslint` on the 11 changed web files (types.ts, overview-page.tsx, stock-page.tsx, finance.ts, finance-theme.tsx, finance-entries-page.tsx, and the six i18n files): clean, exit 0.
- No tests, servers, migrations or database access. `api/.env` not read.

## Test files that may depend on the changed shapes (listed, not edited)
- `api/src/test/java/com/coachingcenter/api/shop/orders/ShopOverviewIT.java`: calls `ShopOverviews` (overview output). Does not construct `ShopOverview`.
- `api/src/test/java/com/coachingcenter/api/finance/FinanceIT.java`: asserts on `bySource` sizes (compares two responses) and batches. Could be affected if its data gets offline sales.
- `api/src/test/java/com/coachingcenter/api/finance/FinanceSwitchOffIT.java`, `api/src/test/java/com/coachingcenter/api/lms/money/LmsFinanceIT.java`: reference finance sources (`OFFLINE_FEES`, `BOOK_REFUNDS` strings); not reviewed in detail.
- `web/tests/lms/w4-web.test.tsx`: loops `FINANCE_SOURCES` and checks that every source has an en and a bn label, and `SOURCE_COLOR.COURSE_PAYMENTS`. Both new keys are present, so it should still pass.
- No test constructs `StockMove` or `ShopOverview` directly, and no web test references `offlineSales` or the new reasons.

## Open questions
1. Sale code placement in stock history: Reason cell (as built) or Note cell?
2. Offline "orders" counts a sale, not an order (per brief). The web label says "{sales} offline sales", so this reads correctly.
3. The sold-in-30-days column counts a set line for each book in the set, per the brief's SQL. A set sale therefore adds to several books' counts.
4. The `SalesBars` chart now shows totals including offline sales. The chart title "Sales, Last 30 Days" is unchanged.
