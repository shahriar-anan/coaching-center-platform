# Report C: Master Admin notifications (stage M5)

Branch `feat/sl-c`, worktree `F:\cc-wt\sl-c`. Brief: `docs/staff-library/agents/C.md`.

## Checks
- `cd api && ./mvnw -q -o compile`: no output, exit 0 (run after all Java edits).
- `grep` of `notices.<method>(` in `api/src/main/java`: each of the 13 call sites appears once.
- `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`: no errors in the changed files. The remaining errors are pre-existing ones in `tests/*.test.tsx` (the grep does not catch `.test.tsx`), none in our files.
- `npx eslint` on the four web notification files plus the two i18n files: 0 errors. One warning in `notifications-page.tsx` (`locale` unused, line 35) is already at HEAD.
- No tests, servers or migrations run.

## Files

### Java: `api/src/main/java/com/coachingcenter/api/`
- `staffnotifications/StaffNotificationKind.java`: 10 kinds appended after `BOOK_STOCK_LOW`, JavaDoc per kind.
- `staffnotifications/StaffNotificationGroup.java`: `ACTIVITY` added before `OTHER`; `of()` checks `ACTIVITY_` first.
- `staffnotifications/StaffTasks.java`: `bookRefund(orderId)`, `bookReview(reviewId)`.
- `staffnotifications/StaffDailySummaryJob.java` (new): `@Scheduled` 09:00 Dhaka, guarded by `app.exam-jobs.scheduled`; `run(LocalDate)` as in the brief.
- `shop/ShopNotices.java`: `MASTER_SQL`; `refundDue`, `reviewWaiting`, `refundRecorded`, `offlineSaleVoided`, `bookPrice`, `setPrice`, `bulkPrice`, `discount`, `shopSettings`; private `activity` and `personName`. Constructor unchanged (JdbcTemplate, StaffNotificationWriter, Clock).
- `shop/ShopSettingsController.java`: injects `ShopNotices`; `shopSettings("SETTINGS")` after the save; returns the saved value.
- `shop/catalog/ShopBookService.java`: injects `ShopNotices` (last constructor argument); `priceAlert` after `clean(input)`; `bookPrice` before the return of `update`. Permission checks unchanged.
- `shop/catalog/ShopSetService.java`: injects `ShopNotices`; `priceAlert` (same condition as the existing money check, reused in the `if`); `setPrice` after the update.
- `shop/catalog/ShopBookBulkService.java`: injects `ShopNotices`; `bulkPrice` in `SALE_PERCENT` (percent) and `CLEAR_SALE` (null), each only when `changed > 0`.
- `shop/catalog/ShopDiscountService.java`: injects `ShopNotices`; `discount(..., "CREATED")` in `create`, `"UPDATED"` in `update`. Nothing in `delete`.
- `shop/orders/ShopOrderTx.java`: `event()` calls `notices.refundDue` when kind is `REFUND_DUE`.
- `shop/orders/ShopStaffOrderTx.java`: imports `StaffTasks`; `returned()` writes a `REFUND_DUE` event when `paid > 0`; `refund()` calls `notices.done(bookRefund)` and `notices.refundRecorded`.
- `shop/orders/ShopCouriers.java`: injects `ShopNotices`; `shopSettings("COURIER")` in `create` and `update`. Nothing in `delete`.
- `shop/orders/ShopCodBlocks.java`: injects `ShopNotices`; `shopSettings("COD_BLOCK")` in `create`. Nothing in `delete`.
- `shop/engage/ShopReviewService.java`: injects `ShopNotices`; after the upsert, if `PENDING`, looks up the review id and calls `reviewWaiting`.
- `shop/engage/ShopReviewModerationService.java`: injects `ShopNotices`; `notices.done(bookReview)` in `approve`, `hide` and `delete`.
- `shop/offline/OfflineSaleService.java`: injects `ShopNotices` (last constructor argument, field added); `offlineSaleVoided` after the audit row in `voidSale`.

### Web
- `web/src/lib/api/exam/staff-notifications.ts`: `ACTIVITY` in `StaffNotificationGroup`.
- `web/src/components/staff/notifications/notifications-page.tsx`: `AREAS` gets `ACTIVITY`.
- `web/src/components/staff/notifications/notification-text.ts`: 10 kinds in `KNOWN_KINDS`; `priceChanges` and `changed` helpers below `money`; 10 switch cases (the activity bulk and settings cases use the `_CLEAR`, `_SETTINGS`, `_COURIER`, `_COD_BLOCK` keys, as the brief says).
- `web/src/i18n/messages/en/staffNotifications.ts`, `bn/staffNotifications.ts`: `tabs.ACTIVITY`, 13 `kind.*` keys (10 kinds, plus `ACTIVITY_BULK_PRICE_CLEAR`, `ACTIVITY_DISCOUNT_CREATED/UPDATED`, `ACTIVITY_SHOP_SETTINGS_*`), `priceList`, `priceSale`, `priceStudent`, `priceNone`. Both languages have the same keys.

## What I found about `FinanceService.summary`
- `summary(from, to, null, null)` is the "all sources" case. `query()` with a null or blank `sources` takes `available(batchId)`, so **null is fine; no need to pass `ALL`**.
- `available()` drops `OFFLINE_FEES` and `OFFLINE_INSTRUCTORS` silently when the offline switch is off. It refuses nothing. The controller passes `sources` straight through, so the job matches it.
- `OTHER_ONLINE` is dropped unless the old `payments` table has a live row.
- `OFFLINE_BOOK_SALES` is not in `ALL` yet (agent E adds it). Until then `bySource` has no such key, so `offlineBookSales` and `offlineSaleCount` read 0. No error.
- `income` is `summary.income()` (all income sources), as the brief says.

## Restock table and condition (`restockWaiting`)
- Table: `shop_stock_alerts` (one row per user and book), joined to `shop_books` on `book_id`.
- Condition: `a.notified_at is null and b.deleted_at is null`, a plain `count(*)`.
- This is the same "open" condition as `ShopOverviews.waiting()` and `ShopStockService` (around line 170). The overview shows only the top books; the job counts all open requests.

## Test files that will break on the new constructor arguments
- None found. A grep of `api/src/test` for `new ShopReviewService(`, `new ShopReviewModerationService(`, `new ShopBookService(`, `new ShopSetService(`, `new ShopBookBulkService(`, `new ShopDiscountService(`, `new ShopSettingsController(`, `new ShopCouriers(`, `new ShopCodBlocks(`, `new OfflineSaleService(`, `new ShopNotices(` gives no hits. Spring wires the new arguments in the integration tests.
- No test enumerates `StaffNotificationGroup` or `StaffNotificationKind` values (`StaffNotificationIT`, `StaffNotificationWriterTest` only check the writer).

## Places I left the brief, and why
1. `StaffDailySummaryJob.daily()` carries `@Transactional`, like `NoticeCleanupJob.nightly()`. Without it, `run()` called from inside the bean is not wrapped in a transaction.
2. Bangla discount wording uses **ডিসকাউন্ট** ("ডিসকাউন্টটি তৈরি করেছেন") instead of the brief's **ছাড়টি**. The bookstore nav (`common.ts`) and `shopErrors.ts` call a discount campaign "ডিসকাউন্ট". Bangla review wording is "রিভিউ", as in the brief and in the shop files.
3. The brief's `ACTIVITY_SHOP_SETTINGS` bn wording "স্টোর সেটিংস" is kept. The nav label is "স্টোর সেটিংস"; the bookstore page title is "বইয়ের দোকানের সেটিংস". I used the nav label.
4. `ShopSetService`: the brief's "store it in `priceAlert`" is implemented as the same condition, reused in the existing money check's `if` (identical behaviour).
5. `ShopBookService`: the existing `if (published && pricesChanged(old, clean))` permission check stays as it was (the brief said not to change it), so `pricesChanged` runs twice. Harmless.

## Open questions
1. **Refund-due dedupe key blocks a second alert.** The key is `BOOK_REFUND_DUE:{admin}:{orderId}` and the writer's unique key never expires. If an order goes to refund due twice (for example "Paid a second time" after an earlier refund due was cleared), the second alert is silently dropped. The brief gives this key exactly, so I did not change it. Suggest adding the event count or time to the key. Needs your decision.
2. **Link target missing in this worktree.** `ACTIVITY_OFFLINE_SALE_VOIDED` links to `/staff/bookstore/offline-sales/{saleId}`, a route agent D adds. Every other link target exists under `web/src/app/(staff)/staff/bookstore/` (or `/staff/finance`).
3. **Review task and the review's status.** If a review is `HIDDEN` and is edited, `ON CONFLICT` keeps it `HIDDEN`, but `write()` still calls `reviewWaiting` because the status variable is `PENDING`. `reviewWaiting` checks `status = 'PENDING'` in SQL, so it returns without an alert. Behaviour is correct, but the call is redundant.
