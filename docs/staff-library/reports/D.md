# Agent D report: offline sales pages (stage M3, web only)

Branch `feat/sl-d`, worktree `F:\cc-wt\sl-d`. Based on the merged B branch (`94c0f7ec`). No API file touched. No tests, servers or migrations run.

## Commits
- `3ace42b7` Bookstore: offline sales pages (list, new sale, detail with void and receipt, cash summary)
- this report, committed after it

## Files (by commit `3ace42b7`)
- `web/src/lib/api/shop/admin-offline.ts` (new): types, `PAYMENT_METHODS`, hooks `useOfflineSales`, `useOfflineSale`, `useCashSummary`, `useOfflineStaff`, `useCreateOfflineSale`, `useVoidOfflineSale`; `fetchOfflinePrice`, `offlineCsvPath`, `offlineReceiptPath`, `todayInDhaka`. Its own `query` helper and `useShopWrite` copy (same logic as `admin-catalog.ts`).
- `web/src/components/shop/admin/offline/offline-text.ts` (new): `methodKey`.
- `web/src/components/shop/admin/offline/offline-sales-page.tsx` (new): `OfflineSalesPage`, filters, totals strip, table, CSV export, pagination.
- `web/src/components/shop/admin/offline/offline-sale-form.tsx` (new): `OfflineSaleForm`, book finder, set picker, lines with stock notes, totals, save.
- `web/src/components/shop/admin/offline/offline-sale-detail.tsx` (new): `OfflineSaleDetail`, void banner, info, lines, totals, Print Receipt, Void dialog.
- `web/src/components/shop/admin/offline/offline-cash-page.tsx` (new): `OfflineCashPage`, date range (default last 7 days in Dhaka), 92-day guard, totals card.
- `web/src/app/(staff)/staff/bookstore/offline-sales/page.tsx`, `new/page.tsx`, `cash/page.tsx`, `[id]/page.tsx` (new): `RequireStaff` for MASTER_ADMIN and SYSTEM_ADMIN.
- `web/src/i18n/messages/en/shopOffline.ts`, `bn/shopOffline.ts`: the full key set from section 6 of the brief. `title` kept.
- `web/src/i18n/messages/en/shopErrors.ts`, `bn/shopErrors.ts`: the five refusal keys only.

## Where I left the brief, and why
- **Nothing differed from the API field names.** I checked `OfflineSaleController` and the DTO records in `OfflineSales.java`; the web types match.
- **Keys added beyond the table:** none. The void reason's "required" message reuses the existing `shopCatalogAdmin.common.required` instead of a new key.
- **Save-button check:** the brief said unit price must be a number ≥ 0. I also require at most 2 decimals and at most 999999.99, because the API rules in PLAN.md 3.2 state those limits.
- **Set picker:** the empty option shows "—" (a symbol, not a text string).
- **Detail page, List Price column:** shown when any line's list price differs from its unit price (the brief said "when it differs"; I read it per sale).
- **Search field:** a visible `<span>` label above `SearchInput`, not a `Field`, because `SearchInput` has no id to attach a label to.
- **Lines table:** uses the shared `Table`, so on phones each line becomes a card and nothing scrolls sideways.
- **Form extras:** `maxLength` on buyer name (120), phone (32), note (500), and qty (3 characters). The plus-one on a repeated add is capped at 999.
- **Save button:** uses `onClick`, not a `<form>` submit.

## Checks
- `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`: no errors in any file I touched. The only `error TS` lines in the whole project are in pre-existing `tests/...` files, which the brief filters out.
- `npx eslint` on `admin-offline.ts`, the `offline/` folder, the four route files, the two `shopOffline.ts` files and the two `shopErrors.ts` files: exit 0, no output.
- `grep -rn "delete\|Delete"` over the offline components, the API client and the route folder: no match after rewording one comment.
- Every `shopOffline.*` key used in the code exists in both `en` and `bn` (78 top-level keys in each, same names).

## Open questions
1. **Cash range, end before start:** the page sends the query and the API's validation error shows in the error state. There is no client-side message for "end before start". Say if you want one (it would need a new key).
2. **Void-dialog required message** reuses an existing key from another namespace. Say if you want a `shopOffline` key for it.
3. **Stock notes on sets** show the smallest count among counted books, as the API gives it. A set line with a quantity above that count shows the red "only N in stock" note.
4. **Not checked in a browser:** nothing was run, per the brief. The phone width, Bangla and dark-mode checks belong to the orchestrator's section 8 pass.
