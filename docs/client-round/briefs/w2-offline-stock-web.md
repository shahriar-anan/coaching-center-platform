# Brief W2: offline sales and stock web, shared money dialogs

Worktree `F:\cc-wt\cr-w2`, branch `cr/w2-offline`. Wave 2 (A1, A3 merged). Features: PLAN F7, F8, F9 (offline), F10 (dialog + offline),
F11 (courier fields in the sale form). Contracts: CONTRACTS 3.1–3.5, 3.10, 4, 5, 6. Owned files: README section 4, row W2.
**W3 uses your two dialogs for online orders: finish steps 1–2 first and commit them early.**

## Read first

- `web/src/components/shop/admin/offline/offline-sale-form.tsx`, `offline-sale-detail.tsx`, `offline-sales-page.tsx`
- `web/src/components/shop/admin/catalog/stock-page.tsx`, `stock-adjust-dialog.tsx`, `books-list.tsx` (how rows, filters and the stock
  column are drawn), `books-filter.ts`, `shop-can.ts`
- `web/src/lib/api/shop/admin-offline.ts`, `admin-catalog.ts` (stock hooks), `types.ts`, `client.ts` (`useShopErrorText`)
- `web/src/components/shop/buy/districts.ts` (the 64 districts), the stubs in `components/shop/admin/money/`
- UI kit: `dialog.tsx`, `field.tsx`, `number-input.tsx`, `segmented-control.tsx`, `switch.tsx`, `select.tsx`, `table.tsx`, `pill.tsx`
- `web/src/i18n/messages/{en,bn}/shopOffline.ts`, `shopCatalogAdmin.ts` (stock block, read only), `shopAdmin.ts` (read only: words)

## Steps (commit after each)

1. **ReturnRefundDialog** (`components/shop/admin/money/return-refund-dialog.tsx`, props fixed by the stub). One table row per line:
   title, "Sold N · Returned M", qty `NumberInput` (0..N−M), "Back on the shelf" switch (shown when `allowRestock`, on by default). Reason
   select (5 reasons), note (required for OTHER), refund amount (pre-filled with Σ qty × unitPaid, capped at paid − refunded; editable;
   0 allowed), method select (required when amount > 0), date (default today, not future). Errors inline; the API error via
   `useShopErrorText` in a `role="alert"` line. Submit builds `ReturnInput` (lines with qty > 0 only; `lineId` or `bookId`/`setId` from the
   row). With `lines` empty (an online order that is not shipped or delivered) the dialog shows only the refund part, titled "Refund".
   Texts in `shopReturns.ts`.
2. **DeleteRecordDialog** (`delete-record-dialog.tsx`). Title "Delete sale"/"Delete order"; one paragraph of what goes (list, CSV, cash
   summary, accounting; Activity keeps a line); the tick "Put the {count} copies back in stock" **on by default**, with the list of books ×
   qty under it; hidden when `preview.copies` is empty; the `paidUnrefunded` warning when present; Cancel / Delete (danger) buttons; the
   confirm calls `onConfirm(restock)`. Texts in `shopReturns.ts`. Commit now; tell the orchestrator in your progress file.
3. **Hooks** in `admin-offline.ts`: `useOfflineDeletePreview(id, enabled)`, `useDeleteOfflineSale()`, `useOfflineReturn()`; invalidate the
   sale, the list and the stock queries on success (copy the existing void hook).
4. **Sale form: discount (F8).** Under the lines: Subtotal; "Discount on the whole sale" with `SegmentedControl` % / ৳ / New total and one
   number field; computed discount and **Total to collect**; send `saleDiscount` (null when 0). Validation as CONTRACTS 3.1.
5. **Sale form: courier (F11).** "Send by courier" switch; when on: name, phone, district `Select` (districts list), area, address line,
   courier `Select` (active couriers via the existing couriers hook), amount to collect (default = total). Send `courier` or null.
6. **Sale detail.** "Void" → **Cancel sale** (texts and dialog body explain: copies back to stock, sale kept as cancelled, out of income).
   Status pill (Cancelled / Partly returned / Returned). Buttons: **Return / Refund** (not when cancelled; opens the dialog with lines from
   `sale.lines`, unitPaid = lineTotal / qty × (1 − saleDiscount / subtotal), or lineTotal / qty when subtotal is 0), **Print courier slip** (only when `sale.courier`; opens
   `/staff/bookstore/print/slips?sale=<id>` in a new tab), **Delete sale** (only when the user can delete: `useShopCan().delete`). Show the
   whole-sale discount line, the courier block, and a "Returns" list (date, copies, refund, method, by). The sales list shows the status pill,
   and every "Void"/"Voided" word in `shopOffline.ts` (list filter, pills, detail line "voided by") becomes Cancel/Cancelled in English;
   the Bangla already says বাতিল.
7. **Stock page (F7).** Rebuild `stock-page.tsx`: section 1 "All books" with filter chips (All, Low, Out, Counted, Not counted → the staff
   books API `stock` filter; read and write `?stock=` in the address so the sidebar strip links work), search, 50 a page, columns per PLAN
   F7, "New book" button; row actions − / + / Change stock (counted) or Mark in/out (not counted). Sections below: History (as today),
   Low stock, Waiting lists.
8. **Stock dialog (F7).** Two modes (`SegmentedControl` "Add or remove" / "Set the exact count"); reasons New copies arrived (RECEIVED, +),
   Damaged (−), Lost (LOST, −), Counting mistake (CORRECTION, ±); the sign is applied from the reason, the number field takes a positive
   count; Set count computes delta = new − now and sends CORRECTION (refuse 0 change). Optional initial delta prop (−1 / +1 from the row
   buttons). "After this change: N copies". Texts in `shopStock.ts`; the reason names "Damaged" → "নষ্ট হয়েছে", "Lost" → "হারিয়ে গেছে".

## Tests (`web/tests/cr-w2/`)

- Return dialog: pre-filled refund, qty limits, OTHER needs a note, method needed when amount > 0, submit payload.
- Delete dialog: tick on by default, hidden with no copies, calls `onConfirm(false)` when unticked, shows the paid warning.
- Sale form: 10% of 750 → 675; New total 700 → discount 50; courier block payload; total sent unchanged when no discount.
- Detail: Cancel label, status pill, buttons by permission (no Delete for System Admin), slip button only with courier.
- Stock page: filter chips set `?stock=`; − opens the dialog with −1; Set count 12 → 9 sends delta −3 CORRECTION; Lost forces negative.

## Done when

All steps committed; `tsc`, `eslint` on changed files and `vitest run tests/cr-w2` pass; progress file current.
