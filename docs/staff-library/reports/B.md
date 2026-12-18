# Report B: offline book sales API (stage M2)

Written by the orchestrator from agent B's final report, because the agent said it could not write report files.

## Commits
- `e7c9f585` Bookstore: offline book sales API (V123, stock moves, receipt, CSV, cash summary) (agent B)
- Orchestrator fix on `feat/sl-b`: sale total cap (see below)

## Files
- `api/src/main/resources/db/migration/V123__shop_offline_sales.sql` (new): the PLAN 3.1 SQL.
- `api/src/main/java/com/coachingcenter/api/shop/ShopStock.java`: seven-argument `move` with `offlineSaleId`; the six-argument one delegates with null.
- `api/src/main/java/com/coachingcenter/api/shop/offline/OfflineSales.java` (new): all DTO records, nested in one holder.
- `api/src/main/java/com/coachingcenter/api/shop/offline/OfflineSaleService.java` (new).
- `api/src/main/java/com/coachingcenter/api/shop/offline/OfflineSaleController.java` (new): the nine routes, literal paths above `{id}`.
- `api/src/main/java/com/coachingcenter/api/shop/orders/ShopOfflineReceiptPdf.java` (new).

## Places the agent left the brief
1. DTOs are nested in one holder file (the brief allows this).
2. The 92-day cash summary limit is inclusive: `(to - from) + 1 <= 92`.
3. `ShopPdfPen` has no red, so the receipt defines its own red locally.
4. The receipt endpoint loads the sale twice (once for the file name, once in `receipt`). Harmless.
5. Staff names use `coalesce(admin_profiles.full_name, users.email)`. `users.email` exists and is nullable.
6. A book deleted between the item load and the stock lock gives `notFound`. The brief does not cover this.
7. `ShopSwitchFilter` already covers `/api/v1/staff/shop/**`; nothing changed.

## Orchestrator fix
- The sale total is `NUMERIC(12,2)`. Fifty lines of 999 copies at up to 999,999.99 can exceed it, and the insert would fail with a 500.
- Added `MAX_TOTAL = 9999999999.99` and a validation on `lines` ("This sale is too large. Split it into two sales.") when the total or the list total is above it, before anything is saved.

## Checks
- Agent B: `cd api && ./mvnw -q -o compile` printed nothing, exit 0.
- `grep -rn "OFFLINE_SALE_VOID" api/src/main`: only the audit action `SHOP_OFFLINE_SALE_VOIDED`. The stock reasons are `OFFLINE_SALE` and `OFFLINE_VOID`.
- The orchestrator will compile again after the merge.

## Open questions
- Agent D needs the five refusal keys in `shopErrors.ts`.
- Agent C needs the void hook at the end of `voidSale`, before `return detail(id)`.
