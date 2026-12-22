# Brief A1: offline sales API (discount, courier, returns, delete, refunds in Finance)

Worktree `F:\cc-wt\cr-a1`, branch `cr/a1-offline`. Features: PLAN F8, F9 (offline), F10 (offline), F11 (offline fields).
Owned files: README section 4, row A1. Contracts: CONTRACTS 1, 2, 3.1–3.5.

## Read first

- `api/.../shop/offline/OfflineSaleService.java` (whole), `OfflineSales.java`, `OfflineSaleController.java` (or the controller in that folder)
- `api/.../shop/ShopReturns.java`, `ShopDeletes.java`, `ShopStock.java`, `ShopErrors.java`, `ShopSupport.java`, `ShopAccess.java`
- `api/.../shop/orders/ShopOfflineReceiptPdf.java`, `ShopPdfPen.java` (read only)
- `api/.../finance/FinanceService.java` (how `BOOK_REFUNDS` and `OFFLINE_BOOK_SALES` are registered)
- `api/.../shop/orders/ShopCheckoutService.java`: how checkout normalises the phone and checks the district (copy the same calls)
- `api/src/main/resources/db/migration/V123__shop_offline_sales.sql`, `V124__client_round.sql`

## Steps (commit after each)

1. **Records.** In `OfflineSales.java`: extend `OfflineSaleInput`, add `OfflineDiscountInput`, `OfflineCourierInput`, `OfflineCourier`; append the
   new fields to `OfflineSale`, `OfflineLine`, `OfflineSaleRow` (CONTRACTS 3.1 order). Fix every `new …(` in your files. Compile.
2. **Create.** In `create`: compute subtotal (today's `total`), the discount (CONTRACTS 3.1 rules; `discountTooHigh`), `total = subtotal − discount`.
   Validate the courier block when present (`courierMissing` when collectAmount is null; field errors for the rest). Insert the new columns.
   Keep the 999,999.99 cap on subtotal and total. Compile.
3. **Read.** `detail` and the list read the new columns (`coalesce(subtotal, total)` for the subtotal); `status` and `returnedQty` from `ShopReturns.returnedByOfflineItem`; `returns` from
   `ShopReturns.forSale`; `refunded` from `refundedForSale`; courier name by joining `shop_couriers`; weight: sum of `shop_books.weight_grams × qty`
   (a set line: each book of the set × qty), null when none known. Compile.
4. **Cancel.** `voidSale`: give back only `ShopDeletes.copiesOutForSale` (not every sold copy) so a partly returned sale is not over-returned.
   Message and audit stay. Compile.
5. **Return.** New `returnItems(UUID id, ShopReturns.ReturnInput input)` + route `POST /offline-sales/{id}/returns` (SHOP_ORDERS):
   lock the sale row `for update`; rules of CONTRACTS 3.4 in that order; stock moves exactly as CONTRACTS 3.4 (restocked: one linked
   `OFFLINE_RETURN` move; written off: the linked `OFFLINE_RETURN` move **and** an unlinked `DAMAGED` move; sets → each book);
   `ShopReturns.insert(saleId, null, …)` with `Line(bookId, setId, offlineItemId, title, qty, restock)`; audit `SHOP_OFFLINE_SALE_RETURNED`;
   return `detail(id)`. `refundedOn` null or blank = today (Dhaka, through the clock). Compile.
6. **Delete.** `deletePreview(id)` and `delete(id, boolean restock)` + routes (SHOP_DELETE via `access.require(Permissions.SHOP_DELETE)`),
   exactly the steps of CONTRACTS 3.3. The snapshot is the `OfflineSale` from `detail(id)` taken **before** the delete. Compile.
7. **CSV, cash summary, receipt.** CONTRACTS 3.5. The receipt: Subtotal, whole-sale discount line ("Discount on the whole sale (10%)" or
   "(Tk 50.00)" in the PDF's existing money style), Total, then one line per return ("Returned 22 Dec: 1 copy, refund Tk 250.00").
   Compile.
8. **Finance.** Add `OFFLINE_BOOK_REFUNDS` (constant, every list `BOOK_REFUNDS` is in, the `BOOK_PARTS` map). Compile.

## Tests to write (compile only, do not run)

`api/src/test/java/com/coachingcenter/api/shop/offline/OfflineSaleClientRoundIT.java`. There is no offline-sale IT yet: copy the setup
of `api/src/test/java/com/coachingcenter/api/shop/orders/ShopOverviewIT.java` (sign-in via `ShopOrderTestLogin`, books via `ShopTestData`):
- 10% discount on 750 → total 675, `sale_discount_percent` 10; TOTAL 700 → discount 50; AMOUNT above subtotal → `discountTooHigh`.
- Courier block without collect amount → `courierMissing`; with it → detail returns the courier and weight.
- Return 1 of 3 with restock → stock +1, status PARTLY_RETURNED, `returnedQty` 1; returning 3 more → `returnTooMany`; refund above
  total → `refundTooHigh`; on a cancelled sale → `returnCancelled`.
- Cancel after a partial return gives back only the rest.
- Written-off return (restock false) of 1 copy: stock unchanged, history has `OFFLINE_RETURN +1` (linked) and `DAMAGED −1` (unlinked);
  a following delete with restock gives back only the other copies.
- Delete with restock → stock back, snapshot row, sale gone, stock move rows kept with `offline_sale_id` null and reason SALE_DELETED;
  delete without restock → delta 0 rows; System Admin → 403.
- Finance lists `OFFLINE_BOOK_REFUNDS` for a refund on its date.

## Done when

All steps committed; `cr-mvn.ps1 -Agent A1 -Goal test-compile` passes; progress file current.

## Pitfalls

- Do not change `ShopReturns`/`ShopDeletes`; if they lack something, "Needs orchestrator".
- `ShopStock.move` refuses a book deleted from the catalogue; `copiesOutForSale` already skips them. For returns, skip restocking a book
  that is deleted (look it up with `deleted_at is null`) and still record the line.
- Sets: a set line has `set_id`; its books come from `shop_set_books` (see the existing `copies(items)` helper).
- Keep every existing behaviour of create/void/list when the new fields are absent (old clients send no `saleDiscount`/`courier`).
