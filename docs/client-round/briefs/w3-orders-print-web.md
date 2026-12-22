# Brief W3: online orders web, courier slip print page, settings

Worktree `F:\cc-wt\cr-w3`, branch `cr/w3-orders`. Wave 2 (A2, A3 merged; W2's dialogs merged first or available as stubs with final
props). Features: PLAN F9 (online), F10 (online), F11 (print page, buttons, sender settings), F10 item 9 (policy). Contracts: CONTRACTS
3.6–3.8, 4, 5, 6. Owned files: README section 4, row W3.

## Read first

- `web/src/components/shop/admin/orders/order-detail.tsx`, `order-actions.tsx`, `orders-list.tsx`, `settings-page.tsx`, `shop-caps.ts`
- `web/src/lib/api/shop/admin-orders.ts`, `types.ts`, `client.ts`
- `web/src/components/shop/admin/money/*` (W2's dialogs; use them, do not copy them)
- `web/src/components/ui/print-area.tsx`, `web/src/app/globals.css` `@media print` block, `web/src/components/student/admission/print-sheet.tsx`
  (how a printable page is laid out and printed)
- `web/src/components/shop/buy/order-page.tsx` (student order page)

## Steps (commit after each)

1. **Hooks** in `admin-orders.ts`: `useOrderDeletePreview(id, enabled)`, `useDeleteOrder()`, `useOrderReturn()`, `useReversePayment()`;
   new `lib/api/shop/slips.ts` with `useSlips(query)`. Invalidate the order, the list and the overview on success.
2. **Order detail actions.** From `nextActions`: show **Return / Refund** for `RETURN_REFUND` (W2's dialog; lines from `order.returnable`,
   `unitPaid` = `unitPrice`, `paid` = `order.paid` (it already includes cash received), `refunded` = `refundAmount ?? 0`, `allowRestock`
   true; when `returnable` is empty the dialog is refund-only); **Delete order** for
   `DELETE` (W2's delete dialog with `kind="order"`; after delete go to the orders list); **Mark payment as reversed** for
   `REVERSE_PAYMENT` (a small dialog with a required note). **Stop rendering** the old `RETURN` and `REFUND` buttons (leave their code paths
   if other kinds share them). Show a "Returns" list on the order (date, reason, copies, refund, by).
3. **Slip buttons.** Order detail "Courier slip" and the list's "Print slips" open `/staff/bookstore/print/slips?orders=<ids>` in a new tab
   (instead of the PDF).
4. **Print page** (`components/shop/admin/print/slips-print-page.tsx`, page stub exists): reads `sale` or `orders` from the address, loads
   `useSlips`, renders one `<section>` per slip inside `PrintArea`, each `break-after: page` and sized for A4 portrait (`@page { size: A4;
   margin: 12mm }` in a page-local `<style>`). Layout per PLAN F11, black on white, Bangla text rendered by the browser. A toolbar (hidden in
   print) with "Print" (`window.print()`) and the slip count. Code 128 barcode as an inline SVG from a small local function
   `code128Svg(text)` in `components/shop/admin/print/code128.ts` (Code 128 B; write it with a unit test; no new package).
   Empty, loading and error states from the UI kit.
5. **Settings.** "Courier slip sender" card (name, phone, address) and "Refund policy" card (English, Bangla textareas) in
   `settings-page.tsx`, saved with the existing settings save.
6. **Student order page.** When the public info has a policy for the current language, show a "Refund policy" heading and the text
   (`whitespace-pre-line`) under the order.

## Tests (`web/tests/cr-w3/`)

- Detail: buttons follow `nextActions`; no old Return/Refund buttons; delete navigates to the list; reverse needs a note.
- Print page: two orders → two sections; sale without courier shows the API refusal; COD shows "COLLECT ON DELIVERY"; Bangla address text
  appears as given.
- `code128Svg("OFS-000042")` returns an SVG whose bar widths sum to the expected module count (start + data + checksum + stop).
- Settings: the five new fields are sent.

## Done when

All steps committed; `tsc`, `eslint` on changed files and `vitest run tests/cr-w3` pass; progress file current.
