# Brief A3: slips, settings, attention counts, stock reason, writer names, activity label

Worktree `F:\cc-wt\cr-a3`, branch `cr/a3-support`. Features: PLAN F7 (LOST), F10 (policy text), F11 (slip data, sender), F13 (one
writer name), F14 (counts). Contracts: CONTRACTS 3.7–3.10. Owned files: README section 4, row A3.

## Read first

- `api/.../shop/ShopSettings.java`, `ShopSettingsController.java`, `ShopAccess.java`, `ShopSupport.java`, `ShopErrors.java`
- `api/.../shop/orders/ShopOrderPdfs.java` (read only: what the old slip shows, `weights`), `ShopStaffOrdersController.java` (read only:
  how it builds the weights map for slips), `ShopStaffOrders.java` (read only: loading a staff order)
- `api/.../shop/offline/OfflineSaleService.java` (read only: how a sale and its lines are read)
- `api/.../shop/orders/ShopOverviews.java` (read only: `needAction()`, low/out counts), `api/.../shop/engage/ShopReviewModerationService.java` (read only)
- `api/.../shop/store/PublicStoreController.java` and the info record it returns
- `api/.../shop/catalog/ShopStockService.java`, `ShopWriterService.java`, `ShopBookImportService.java`
- `api/.../shop/activity/ShopActivityService.java`

## Steps (commit after each)

1. **Settings.** Append the five fields to `ShopSettings.Values` and DEFAULTS (CONTRACTS 3.8), with checks in `check(...)`. The info route
   adds the two policy fields. Compile.
2. **Slips.** New package `api/.../shop/slips/`: `ShopSlipController` (`GET /api/v1/staff/shop/slips`, SHOP_ORDERS) and `ShopSlipService`
   reading with `JdbcTemplate` (do not call the offline or order services' private code; write the small queries you need). Records
   `SlipSheet`, `Slip`, `SlipRecipient`, `SlipLine`, `SlipSender` matching CONTRACTS 3.7 exactly. Exactly one of `sale`/`orders`, else a field
   error. Unknown ids → 404. Compile.
   **Wave note:** the offline courier columns exist after V124 even before A1 merges; read them straight from `shop_offline_sales`.
3. **Attention.** New package `api/.../shop/attention/`: `ShopAttentionController` (`GET /api/v1/staff/shop/attention`, SHOP_VIEW) and
   `ShopAttentionService` with one query per group (CONTRACTS 3.9). Copy the SQL of `needAction()` and of the overview low/out counts
   rather than calling private methods. Compile.
4. **Stock LOST.** `ShopStockService`: accept `LOST` (negative only). Compile.
5. **Writers.** `ShopWriterService.clean(...)`: names may be blank one at a time (`writerNameMissing` when both are blank); fill the blank one
   from the other. Same rule where the book import creates writers. Compile.
6. **Activity label.** `ShopActivityService`: wrap the `case … end` in `coalesce(…, (select d.code from shop_deleted_records d where
   d.record_id = a.entity_id order by d.deleted_at desc limit 1))`. Compile.

## Tests to write (compile only)

- `api/src/test/java/com/coachingcenter/api/shop/slips/ShopSlipIT.java`: offline sale with courier → one slip with sender from settings;
  without courier → `slipNoCourier`; three online orders → three slips in the given order; 51 ids → `slipTooMany`; COD due shows as collect.
- `api/src/test/java/com/coachingcenter/api/shop/attention/ShopAttentionIT.java`: a placed order raises `toConfirm`; a paid cancelled order
  without refund raises `refundsDue`; a book at 0 raises `outOfStock`; a student gets 403.
- In a new `ShopSupportClientRoundIT.java`: LOST −2 works, LOST +2 field error; writer with only `nameBn` saves both columns; both blank →
  `writerNameMissing`; settings round trip keeps the five fields; public info shows the policy only when set.

## Done when

All steps committed; `cr-mvn.ps1 -Agent A3 -Goal test-compile` passes; progress file current.

## Pitfalls

- Settings are stored per field in `site_settings` (`shop.<field>`); a new field needs no migration. DEFAULTS must list the new values in
  the record's order.
- The slip date for an online order is the Dhaka day of `created_at`; for an offline sale it is `sold_on`.
