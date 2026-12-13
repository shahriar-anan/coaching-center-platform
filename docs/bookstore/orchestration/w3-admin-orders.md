# Agent W3: staff overview, orders, customers and settings (web)

Worktree `F:\cc-wt\shop-w3`, branch `shop/w3-admin-orders`. Web only. Read README.md, PLAN.md sections 4–6, and contracts.md
sections 3.5, 3.7, 4 and 5 first. Look at existing staff pages for layout (`components/staff/`, `components/content/blog/blog-staff-list.tsx`,
the course orders staff pages under `components/courses`).

## Files you own
- `web/src/components/shop/admin/orders/**` (the stubs are yours: keep names and props)
- `web/src/lib/api/shop/admin-orders.ts` (hooks for contracts 3.5 and 3.7)
- `web/src/i18n/messages/{en,bn}/shopAdmin.ts`
- `web/src/components/staff/home/admin-home.tsx`: one "Bookstore" tile only (orders needing action), shown when `shopEnabled` and the caller has `SHOP_ORDERS`
- `web/tests/shop-w3/**`
- `docs/bookstore/orchestration/progress/w3.md`

## Use, do not change
The UI kit (`PageHeader`, `Table`, `Pill`, `SegmentedControl`, `ConfirmDialog`, `Drawer`, `Sheet`), the shop kit, `lib/api/shop/*`
foundation files, `useRole()` / permission helpers (find how staff pages check permissions: `grep -rn "hasPermission\|usePermissions" web/src/lib`).

## Stubs you fill
| File | Export | Page |
|---|---|---|
| `overview-page.tsx` | `ShopOverview` | `/staff/bookstore` |
| `orders-list.tsx` | `StaffOrdersList` | `/staff/bookstore/orders` |
| `order-detail.tsx` | `StaffOrderDetail({ id })` | `/staff/bookstore/orders/<id>` |
| `customers-page.tsx` | `ShopCustomers` | `/staff/bookstore/customers` |
| `customer-detail.tsx` | `ShopCustomerDetail({ userId })` | `/staff/bookstore/customers/<userId>` |
| `settings-page.tsx` | `ShopSettingsPage` | `/staff/bookstore/settings` |

## Steps (commit after each)

1. **Hooks and messages.** Commit.
2. **Overview:**
   - Stat tiles (sales today, 7 and 30 days; needs action; COD cash due); a small 30-day sales bar chart in theme colours (read the `dataviz` guidance in the repo if any, else plain bars with labels and no legend).
   - Lists: low and out of stock (link to W4's `/staff/bookstore/stock`), top sellers, search misses (link to `/staff/bookstore/storefront#searches`), waiting lists.
   - Commit.
3. **Orders list:**
   - Status tabs with counts ("Needs action" first). Filters for payment, delivery, courier, dates, and search. All in the address.
   - Row checkboxes, and bulk Packed / Shipped (pick a courier) / Print invoices / Print slips (opens the PDF in a new tab). Refused ids are shown with their reason.
   - A `risky` flag pill; CSV export link.
   - Phones get a card list instead of the table.
   - Commit.
4. **Order page:**
   - Header: order number, status pill, created time, total / paid / due.
   - The timeline, items, buyer (with a link to the customer), address (editable before shipping), delivery and payment.
   - **Next actions** only from `nextActions`:
     - each opens a small dialog when it needs input: courier and tracking for SHIP, a reason for CANCEL, amount and note for REFUND, the amount for CASH_RECEIVED;
     - the "Phone confirmed" toggle;
     - notes.
   - Invoice and slip links.
   - Errors show `shopErrors.<key>` text.
   - Commit.
5. **Customers:** the list (orders, spend, delivered, returned, a blocked pill) and the detail (orders and COD block or unblock with a reason, MONEY only). Commit.
6. **Settings:**
   - One page of cards: Delivery (fees, days, free-from), Cash on delivery (on, advance, max open, block after returns), Pickup (on, address, hours), Couriers (list with add / edit / deactivate; tracking URL with `{code}`), Orders (number prefix, invoice footer), Badges (new days, best-seller count), Reviews (on, who, moderation, text, on cards), Student price (on), Homepage row (on, section).
   - Only MONEY can save; others see the values read-only.
   - The tile in `admin-home.tsx`.
   - Commit.
7. **Tests** (`web/tests/shop-w3/`):
   - order actions shown only from `nextActions`;
   - the SHIP dialog needs a courier;
   - bulk refused ids shown;
   - settings read-only without MONEY;
   - filters ↔ address.
   - Run `npx vitest run tests/shop-w3`, then tsc and eslint. Commit.
