# Agent D: offline sales pages (stage M3, web only)

**Worktree:** `F:\cc-wt\sl-d` · **Branch:** `feat/sl-d` · **Wave:** W2 (in parallel with C, E, F; they never touch your files).
Your branch starts after agent B's API was merged. Read `api/src/main/java/com/coachingcenter/api/shop/offline/` to confirm every
field name below, but **do not edit any API file**.

## Goal
Four staff pages under **Bookstore → Offline Sales**, for the Master Admin and System Admins:

| Route | Page |
|---|---|
| `/staff/bookstore/offline-sales` | list with filters, totals, CSV export |
| `/staff/bookstore/offline-sales/new` | new sale form |
| `/staff/bookstore/offline-sales/[id]` | one sale: lines, totals, Print Receipt, Void Sale |
| `/staff/bookstore/offline-sales/cash` | cash summary per day, staff member and payment method |

The nav entry ("Offline Sales") and the empty translation namespace `shopOffline` already exist (orchestrator scaffold).

## Rules (from PLAN.md section 6; read it too)
- Create or edit **only** these files:
  - new `web/src/lib/api/shop/admin-offline.ts`;
  - new files under `web/src/components/shop/admin/offline/`;
  - new route files under `web/src/app/(staff)/staff/bookstore/offline-sales/`;
  - `web/src/i18n/messages/en/shopOffline.ts` and `bn/shopOffline.ts`;
  - `web/src/i18n/messages/en/shopErrors.ts` and `bn/shopErrors.ts` (add 5 keys only).
- Do **not** edit `types.ts`, `keys.ts`, `admin-catalog.ts`, `staff-nav.ts`, `common.ts` or `index.ts`.
- No tests, no servers, no API calls by hand. Checks: `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`
  and `npx eslint <your files>`.
- Commit on `feat/sl-d`, ending with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`. Never push, merge or reset.
- Stuck twice on the same error: stop and write it in your report.
- **UI text:** every visible string comes from i18n (`t("shopOffline.…")`). English uses Title Case for headings and buttons and sentence
  case for help text. Bangla uses the exact texts in section 6.
- **No delete anywhere.** Removing a line from the form before saving is fine (it is not a saved record).

## Read first (copy these patterns)
- `web/src/components/shop/admin/catalog/discounts-page.tsx`: `PageHeader` with breadcrumbs, `Table`/`Column`, `Dialog`, `Field`,
  `TextInput`, `Select`, `Button`, `toast`, `useShopErrorText`, `ErrorState`, `EmptyState`.
- `web/src/lib/api/shop/admin-catalog.ts`: `apiRequest`, the `query(...)` helper (copy it into your file), `useShopWrite` (copy the
  idea), and `shopKeys.staffList(area, query)` from `@/lib/api/shop/keys`.
- `web/src/components/shop/admin/catalog/book-finder.tsx`: `BookFinder` (search a book, `onPick(row)`).
- `useStaffSets()` in `admin-catalog.ts` (the list of sets).
- `web/src/components/shop/admin/orders/staff-files.ts`: `openStaffPdf(path)` and `downloadStaffFile(path, name)`.
- `web/src/app/(staff)/staff/bookstore/orders/[id]/page.tsx`: the route-file pattern (`"use client"`, `RequireStaff`, `use(params)`).
- `web/src/components/ui/pagination.tsx`: `Pagination({ page, totalPages, onPage })`.
- `web/src/components/shop/admin/catalog/book-editor.tsx` ~289: a `type="date"` input.
- `web/src/lib/format`: `formatMoney`, `formatDate`, `formatNumber`, `formatDateTime`.

## Step 1: `web/src/lib/api/shop/admin-offline.ts`
`"use client"` at the top, then a JSDoc line: "Offline book sales: the staff calls (docs/staff-library/PLAN.md 3.3)."

### Types (exact names and fields)
```ts
export type PaymentMethod = "CASH" | "BKASH" | "NAGAD" | "CARD" | "OTHER";
export const PAYMENT_METHODS: readonly PaymentMethod[] = ["CASH", "BKASH", "NAGAD", "CARD", "OTHER"];
export type OfflineLineInput = { bookId?: string; setId?: string; qty: number; unitPrice: number };
export type OfflineSaleInput = { soldOn: string; buyerName?: string; buyerPhone?: string; paymentMethod: PaymentMethod; note?: string; lines: OfflineLineInput[] };
export type OfflineLine = { id: string; bookId: string | null; setId: string | null; title: string; qty: number; unitPrice: number; listPrice: number; lineTotal: number };
export type OfflineSale = {
  id: string; saleCode: string; soldOn: string; buyerName: string | null; buyerPhone: string | null; paymentMethod: PaymentMethod;
  note: string | null; listTotal: number; total: number; itemCount: number; createdById: string; createdByName: string | null;
  createdAt: string; voidedAt: string | null; voidedByName: string | null; voidReason: string | null; lines: OfflineLine[];
};
export type OfflineSaleRow = { id: string; saleCode: string; soldOn: string; buyerName: string | null; paymentMethod: PaymentMethod; total: number; itemCount: number; createdByName: string | null; voided: boolean };
export type OfflineTotals = { count: number; amount: number; byMethod: Record<PaymentMethod, number> };
export type OfflineSalePage = { items: OfflineSaleRow[]; page: number; size: number; total: number; totals: OfflineTotals };
export type CashRow = { soldOn: string; staffId: string; staffName: string | null; paymentMethod: PaymentMethod; count: number; amount: number };
export type OfflinePrice = { bookId: string | null; setId: string | null; title: string; listPrice: number; stockQty: number | null; counted: boolean };
export type StaffName = { id: string; name: string };
export type OfflineFilter = { from?: string; to?: string; method?: PaymentMethod | ""; staff?: string; q?: string; status?: "ALL" | "ACTIVE" | "VOID" };
```
Money may arrive as a number or a numeric string. Always pass it through `formatMoney(...)` and `Number(...)`, never do maths on a raw
string.

### Hooks and calls
`const base = "/api/v1/staff/shop/offline-sales";`

| Export | Does |
|---|---|
| `useOfflineSales(filter: OfflineFilter, page: number)` | `useQuery`, key `shopKeys.staffList("offline-sales", qs)` where `qs` is the query string; GET `${base}?…` with `page`, `size: 50` |
| `useOfflineSale(id: string)` | GET `${base}/${id}`, key `shopKeys.staffList("offline-sale", id)` |
| `useCashSummary(from: string, to: string)` | GET `${base}/cash-summary?from&to`, key `shopKeys.staffList("offline-cash", from + ":" + to)`, `enabled: Boolean(from && to)` |
| `useOfflineStaff()` | GET `${base}/staff`, key `shopKeys.staffList("offline-staff")` |
| `fetchOfflinePrice(item: { bookId?: string; setId?: string })` | plain async function: `apiRequest<OfflinePrice>(`${base}/price?…`)` |
| `useCreateOfflineSale()` | `useMutation` POST `${base}` with the JSON body; `onSuccess` invalidates `shopKeys.all` |
| `useVoidOfflineSale()` | `useMutation` with input `{ id: string; reason: string }`, POST `${base}/${id}/void` body `{ reason }`; invalidates `shopKeys.all` |
| `offlineCsvPath(filter: OfflineFilter)` | returns `"/api/v1/staff/shop/offline-sales.csv?…"` |
| `offlineReceiptPath(id: string)` | returns `${base}/${id}/receipt.pdf` |

Check how `apiRequest` sends a JSON body by reading another POST in `admin-catalog.ts` (for example the discount save), and copy it.

Add the helper:
```ts
/** Today's date in Dhaka as YYYY-MM-DD. */
export function todayInDhaka(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
}
```

## Step 2: route files
Each route file is like `orders/[id]/page.tsx`: `"use client"`, `RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}`, rendering one
component.

| File | Renders |
|---|---|
| `app/(staff)/staff/bookstore/offline-sales/page.tsx` | `<OfflineSalesPage />` |
| `app/(staff)/staff/bookstore/offline-sales/new/page.tsx` | `<OfflineSaleForm />` |
| `app/(staff)/staff/bookstore/offline-sales/cash/page.tsx` | `<OfflineCashPage />` |
| `app/(staff)/staff/bookstore/offline-sales/[id]/page.tsx` | `<OfflineSaleDetail id={id} />` |

`new` and `cash` are folders next to `[id]`, so Next.js picks them before `[id]`.

## Step 3: components in `web/src/components/shop/admin/offline/`

### 3.1 `offline-text.ts`
```ts
/** The i18n key of a payment method's name. */
export function methodKey(method: string): string {
  return `shopOffline.method.${["CASH", "BKASH", "NAGAD", "CARD", "OTHER"].includes(method) ? method : "OTHER"}`;
}
```

### 3.2 `offline-sales-page.tsx`: `export function OfflineSalesPage()`
- **`PageHeader`:**
  - title `t("shopOffline.title")`;
  - breadcrumbs: Bookstore (`common.staffNavGroup.bookstore`, `/staff/bookstore`) › Offline Sales;
  - actions: a `Link` button "New Sale" to `/staff/bookstore/offline-sales/new`, a secondary `Link` "Cash Summary" to `…/cash`, and a
    ghost button "Export CSV" calling `downloadStaffFile(offlineCsvPath(filter), "offline-sales.csv")` (show an error toast on failure).
  - See how other pages render a link as a button (search `asChild` or `Link` inside `Button` in `components/shop/admin`); copy that.
- **Lead text:** `shopOffline.lead`.
- **Filters** in a responsive grid (`grid gap-3 sm:grid-cols-2 lg:grid-cols-6`):
  - From date and To date (`type="date"`);
  - Payment Method `Select` (All + the five);
  - Staff `Select` (All + `useOfflineStaff()`);
  - Status `Select` (All, Active, Void);
  - Search (`SearchInput`).
  Any filter change sets page back to 0.
- **Totals strip** (from `data.totals`): "{count} sales" and the amount, then one small `Pill` per method with its amount, only for
  amounts above 0. A short note below: `shopOffline.totalsNote` ("Void sales are not counted.").
- **`Table` columns:**
  - Sale (a `Link` to the detail, showing `saleCode`);
  - Date (`formatDate(soldOn)`);
  - Buyer (or "—");
  - Method;
  - Copies (`itemCount`);
  - Total (`formatMoney`);
  - Staff;
  - Status (a `Pill` "Void" with the warn tone when `voided`, else nothing).
- `EmptyState` with `shopOffline.empty` and a "New Sale" action.
- `Pagination` when `Math.ceil(total / size) > 1`.

### 3.3 `offline-sale-form.tsx`: `export function OfflineSaleForm()`
State: `lines` (array of `{ key: string; bookId?: string; setId?: string; title: string; listPrice: number; stockQty: number | null; counted: boolean; qty: string; unitPrice: string }`),
`soldOn` (default `todayInDhaka()`), `method` (default `"CASH"`), `buyerName`, `buyerPhone`, `note`, `error`.

**Layout:** two columns on `lg` (`grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]`).

**Left column**
1. A card "Add Books":
   - `BookFinder` (`picked={null}`, `onPick={(row) => void add({ bookId: row.id })}`, `onClear={() => {}}`, caption and clear label
     from i18n);
   - under it, a `Select` of sets (`useStaffSets()`, label `title` via `titleOf` if the set has en/bn titles; read the `StaffSet`
     type) with an "Add Set" button.
   - `add(item)` calls `fetchOfflinePrice(item)`:
     - if that book or set is already in `lines`, add 1 to its `qty` instead;
     - else push a line with `qty: "1"` and `unitPrice: String(Number(price.listPrice))`;
     - errors go to a toast through `useShopErrorText()`.
2. **Lines** as a `Table` or a simple list. Each row:
   - Title;
   - a stock note: `shopOffline.inStock` with the count when `counted`, else `shopOffline.notCounted`. When `counted` and
     `Number(qty) > stockQty`, the note becomes red `shopOffline.notEnough`;
   - a Qty `TextInput` (`inputMode="numeric"`, `min 1`, `max 999`);
   - a Unit Price `TextInput` (`inputMode="decimal"`);
   - when the unit price is below `listPrice`, a small line "List price ৳X" (`shopOffline.listPrice`);
   - the line total;
   - a ghost "Remove" button (`shopOffline.removeLine`).
   - Empty state: `shopOffline.noLines`.

**Right column** (a sticky card on `lg`, `lg:sticky lg:top-20`)
- Sale Date (`type="date"`, `max={todayInDhaka()}`);
- Payment Method `Select`;
- Buyer Name, Buyer Phone (both optional, hint `shopOffline.optional`);
- Note (optional);
- Totals: "List Total", "Discount" (only when above 0), "Total";
- the "Save Sale" button.
  - Disabled when there are no lines, when any qty is not a whole number from 1 to 999, when any unit price is not a number ≥ 0, or
    while saving.

**Save**
- `useCreateOfflineSale().mutateAsync({ soldOn, paymentMethod: method, buyerName: buyerName.trim() || undefined, buyerPhone: buyerPhone.trim() || undefined, note: note.trim() || undefined, lines: lines.map(l => ({ bookId: l.bookId, setId: l.setId, qty: Number(l.qty), unitPrice: Number(l.unitPrice) })) })`.
- On success: toast `shopOffline.saved` with the sale code, then `router.push("/staff/bookstore/offline-sales/" + sale.id)`
  (`useRouter` from `next/navigation`).
- On error: show `errorText(error)` in a `role="alert"` paragraph above the button.

**Header:** `PageHeader` title `shopOffline.newTitle`, breadcrumbs Bookstore › Offline Sales (link) › New Sale. Lead text
`shopOffline.newLead`.

### 3.4 `offline-sale-detail.tsx`: `export function OfflineSaleDetail({ id }: { id: string })`
- **Loading:** `Skeleton`. **Error:** `ErrorState`.
- **`PageHeader`:**
  - title `saleCode`;
  - breadcrumbs Bookstore › Offline Sales › code;
  - actions: "Print Receipt" (`openStaffPdf(offlineReceiptPath(id))`, error toast on failure), and "Void Sale" (`variant="danger"`, only
    when `voidedAt` is null).
- **Void banner:** when voided, a warn box at the top: `shopOffline.voidedBy` with name, date (`formatDateTime`) and reason.
- **Info panel** (two-column definition list):
  - Sale Date, Payment Method, Buyer, Phone, Recorded By (`createdByName`), Recorded At (`formatDateTime`), Note.
  - Hide empty optional rows.
- **Lines `Table`:** Item, Qty, Unit Price, List Price (only when it differs), Line Total.
- **Totals:** List Total (when it differs), Discount (when above 0), Total.
- **Void dialog** (`Dialog`):
  - title `shopOffline.voidTitle`;
  - body `shopOffline.voidBody` ("The copies go back to stock. The sale stays in the list, marked void.");
  - a required Reason textarea (use the textarea pattern from another staff form; search `textarea` under `components/staff`);
  - buttons Cancel and "Void Sale" (danger).
  - On confirm: `useVoidOfflineSale().mutateAsync({ id, reason })`, toast `shopOffline.voided`, close. Errors show in the dialog.

### 3.5 `offline-cash-page.tsx`: `export function OfflineCashPage()`
- **Header:** `PageHeader` title `shopOffline.cashTitle`, breadcrumbs Bookstore › Offline Sales › Cash Summary. Lead `shopOffline.cashLead`.
- **Dates:** from and to, defaulting to 6 days ago and today in Dhaka. Compute 6 days ago from `todayInDhaka()` by building
  `new Date(today + "T00:00:00+06:00")` and subtracting 6 × 86 400 000 ms, then formatting with the same `Intl` call.
- If the range is longer than 92 days, show `shopOffline.rangeTooLong` and do not query.
- **`Table`:** Date, Staff, Method, Sales (`count`), Amount.
- Under it, a totals card: one row per method that has an amount, and a bold Grand Total. Sums use `Number(row.amount)`.

### 3.6 Bangla and phone width
All four pages must work at 375 px wide with no sideways scroll:
- tables sit in their own `overflow-x-auto` wrapper if `Table` does not already scroll (read `components/ui/table.tsx`);
- form grids collapse to one column.

## Step 4: i18n
Fill `web/src/i18n/messages/en/shopOffline.ts` and `bn/shopOffline.ts` (keep `title`). Use this exact structure and these texts. If you
need a key that is not here, add it to **both** files and list it in your report.

| Key | en | bn |
|---|---|---|
| `title` | Offline Sales | অফলাইন বিক্রি |
| `lead` | Books sold in the shop, not on the website. Each sale takes its copies from the same stock as online orders. | দোকানে, ওয়েবসাইটের বাইরে বিক্রি হওয়া বই। প্রতিটি বিক্রির কপি অনলাইন অর্ডারের একই স্টক থেকে কমে। |
| `newSale` | New Sale | নতুন বিক্রি |
| `cashSummary` | Cash Summary | ক্যাশ হিসাব |
| `exportCsv` | Export CSV | CSV ডাউনলোড |
| `exportFailed` | The file could not be downloaded. Try again. | ফাইলটি ডাউনলোড হয়নি। আবার চেষ্টা করুন। |
| `from` | From | শুরু |
| `to` | To | শেষ |
| `method.label` | Payment Method | পরিশোধের মাধ্যম |
| `method.CASH` | Cash | ক্যাশ |
| `method.BKASH` | bKash | বিকাশ |
| `method.NAGAD` | Nagad | নগদ |
| `method.CARD` | Card | কার্ড |
| `method.OTHER` | Other | অন্যান্য |
| `staff` | Staff | স্টাফ |
| `all` | All | সব |
| `status.label` | Status | অবস্থা |
| `status.ACTIVE` | Active | চালু |
| `status.VOID` | Void | বাতিল |
| `search` | Sale code, buyer, phone or book | বিক্রি কোড, ক্রেতা, ফোন বা বই |
| `salesCount` | {count} sales | {count}টি বিক্রি |
| `totalsNote` | Void sales are not counted. | বাতিল বিক্রি হিসাবে ধরা হয়নি। |
| `col.sale` | Sale | বিক্রি |
| `col.date` | Date | তারিখ |
| `col.buyer` | Buyer | ক্রেতা |
| `col.copies` | Copies | কপি |
| `col.total` | Total | মোট |
| `col.item` | Item | বই/সেট |
| `col.qty` | Qty | সংখ্যা |
| `col.unitPrice` | Unit Price | একক দাম |
| `col.listPrice` | List Price | মূল দাম |
| `col.lineTotal` | Line Total | লাইনের মোট |
| `col.sales` | Sales | বিক্রি |
| `col.amount` | Amount | টাকা |
| `empty` | No offline sales yet. | এখনো কোনো অফলাইন বিক্রি নেই। |
| `newTitle` | New Offline Sale | নতুন অফলাইন বিক্রি |
| `newLead` | Add each book or set the buyer took, check the price, and save. The stock drops at once. | ক্রেতা যে বই বা সেট নিয়েছেন তা যোগ করুন, দাম মিলিয়ে নিন, তারপর সংরক্ষণ করুন। স্টক সঙ্গে সঙ্গে কমে যাবে। |
| `addBooks` | Add Books | বই যোগ করুন |
| `findBook` | Find a book | বই খুঁজুন |
| `clear` | Clear | মুছুন |
| `pickSet` | Or pick a set | অথবা একটি সেট বাছুন |
| `addSet` | Add Set | সেট যোগ করুন |
| `noLines` | No books added yet. | এখনো কোনো বই যোগ করা হয়নি। |
| `inStock` | {count} in stock | স্টকে {count}টি |
| `notCounted` | Stock not counted | স্টক গোনা হয় না |
| `notEnough` | Only {count} in stock | স্টকে মাত্র {count}টি |
| `listPrice` | List price {amount} | মূল দাম {amount} |
| `removeLine` | Remove | সরান |
| `soldOn` | Sale Date | বিক্রির তারিখ |
| `buyerName` | Buyer Name | ক্রেতার নাম |
| `buyerPhone` | Buyer Phone | ক্রেতার ফোন |
| `note` | Note | নোট |
| `optional` | Optional | ঐচ্ছিক |
| `listTotal` | List Total | মূল দামে মোট |
| `discount` | Discount | ছাড় |
| `total` | Total | মোট |
| `save` | Save Sale | বিক্রি সংরক্ষণ করুন |
| `saved` | Sale {code} saved. | বিক্রি {code} সংরক্ষণ হয়েছে। |
| `printReceipt` | Print Receipt | রসিদ প্রিন্ট করুন |
| `printFailed` | The receipt could not be opened. Try again. | রসিদটি খোলা যায়নি। আবার চেষ্টা করুন। |
| `voidSale` | Void Sale | বিক্রি বাতিল করুন |
| `voidTitle` | Void This Sale? | এই বিক্রি বাতিল করবেন? |
| `voidBody` | The copies go back to stock. The sale stays in the list, marked void. | কপিগুলো স্টকে ফিরে যাবে। বিক্রিটি তালিকায় থাকবে, বাতিল হিসেবে চিহ্নিত হয়ে। |
| `voidReason` | Reason | কারণ |
| `voided` | Sale voided. | বিক্রি বাতিল হয়েছে। |
| `voidedBy` | Voided by {name} on {date}: {reason} | {name} {date} তারিখে বাতিল করেছেন: {reason} |
| `cancel` | Cancel | থাক |
| `recordedBy` | Recorded By | রেকর্ড করেছেন |
| `recordedAt` | Recorded At | রেকর্ডের সময় |
| `phone` | Phone | ফোন |
| `cashTitle` | Cash Summary | ক্যাশ হিসাব |
| `cashLead` | What each staff member took in, by day and payment method. Void sales are left out. | প্রতিদিন কোন স্টাফ কোন মাধ্যমে কত টাকা নিয়েছেন। বাতিল বিক্রি বাদ দেওয়া হয়েছে। |
| `rangeTooLong` | Pick at most 92 days. | সর্বোচ্চ ৯২ দিন বাছুন। |
| `grandTotal` | Grand Total | সর্বমোট |
| `noCash` | No sales in these dates. | এই তারিখগুলোতে কোনো বিক্রি নেই। |

Add the 5 refusal keys to `web/src/i18n/messages/en/shopErrors.ts` and `bn/shopErrors.ts`:

| Key | en | bn |
|---|---|---|
| `offlineLineRepeated` | A book or set is in the list twice. Change its quantity instead. | একই বই বা সেট তালিকায় দুবার আছে। দুবার না রেখে সংখ্যা বাড়ান। |
| `offlineDateRange` | Pick a sale date from the last 365 days, not in the future. | গত ৩৬৫ দিনের মধ্যে একটি তারিখ বাছুন, ভবিষ্যতের তারিখ নয়। |
| `offlineStockShort` | Not enough copies in stock. Correct the stock first, then save the sale. | স্টকে যথেষ্ট কপি নেই। আগে স্টক ঠিক করুন, তারপর বিক্রি সংরক্ষণ করুন। |
| `offlineAlreadyVoid` | This sale is already void. | এই বিক্রি আগেই বাতিল করা হয়েছে। |
| `offlineNoLines` | Add at least one book. | অন্তত একটি বই যোগ করুন। |

## Step 5: checks and finish
1. `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`: no errors.
2. `npx eslint` on every file you created or changed.
3. `grep -rn "delete\|Delete" web/src/components/shop/admin/offline`: no delete action exists.
4. Commit: `Bookstore: offline sales pages (list, new sale, detail with void and receipt, cash summary)` with the trailer line.
5. Write `docs/staff-library/reports/D.md`: files, any field that differed from the API, keys you added beyond the table, check output,
   open questions. Commit it.
6. Final message: commit hashes and files.
