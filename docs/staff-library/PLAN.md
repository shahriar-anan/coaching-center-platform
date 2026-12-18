# Staff library access, offline book sales, Master Admin notifications

Planned 19 Dec 2026 with Shahriar. Branch `feat/client-ui-dec`, worktree `F:\cc-wt\cui-main`, after commit `4c510de8`.
Nothing here is pushed or released. **No tests run until Shahriar says so.**

This is the master plan. The orchestrator reads all of it. Each Haiku agent reads **only** its own brief in `agents/`, plus
section 6 ("Rules for every agent") of this file. Each brief repeats everything that agent needs.

---

## 1. What the client asked, and what Shahriar decided

1. **Everything in the library except deletes is open to System Admins.** Instructors get nothing in the library.
   Refunds, shop settings, couriers and cash-on-delivery blocks are open to System Admins too. Only **deletes** stay with the Master Admin.
2. **Offline book sales.** Staff record books sold in the physical shop: search a book or set, enter the quantity and price, pick how
   the buyer paid, and save. **One shared stock** for offline and online, so an offline sale lowers the same count online orders use.
3. **Payment methods:** `CASH`, `BKASH`, `NAGAD`, `CARD`, `OTHER`.
4. **No buyer link** to student accounts (name and phone are free text only).
5. **Defaults Shahriar accepted:**
   - a sale is **refused when a counted book is short**;
   - **any System Admin or Master Admin may void a sale** with a reason (a void is not a delete);
   - the daily summary is sent at **09:00 Dhaka**.
6. **Notifications** for the Master Admin must cover the new work (section 4).
7. **Finance and Accounting stay Master Admin only**, as today.

## 2. What System Admins can do after this

| Area | Master Admin | System Admin | Instructor |
|---|---|---|---|
| Add, edit, import books, sets, categories, tags, writers; covers and pictures | ✓ | ✓ | ✗ |
| Publish and hide books and sets; show and hide banners and sections; bulk publish | ✓ | ✓ (new) | ✗ |
| Prices on published items, bulk sale %, discounts (create, edit, switch off) | ✓ | ✓ (new) | ✗ |
| Orders: every step, including cancel, cash received, refund | ✓ | ✓ (new) | ✗ |
| Shop settings, couriers (create, edit, switch off), add a cash-on-delivery block | ✓ | ✓ (new) | ✗ |
| Stock, reviews (approve, hide, feature, reply) | ✓ | ✓ | ✗ |
| Offline sales: record, list, receipt, void, export, cash summary | ✓ | ✓ (new) | ✗ |
| **Any delete**: book, set, category, tag, writer, review, banner, section, discount, courier, cash-on-delivery block (unblock) | ✓ | ✗ | ✗ |
| Library activity page, Activity tab, daily summary | ✓ | ✗ | ✗ |
| Finance and Accounting | ✓ | ✗ | ✗ |

Removing a cover, picture or sample file is **editing**, not a delete: it stays open to System Admins (`SHOP_EDIT`, unchanged).
Side effect accepted: System Admins hold `SHOP_MONEY`, so the Payment records page shows them the bookstore sales list
(`PaymentRecordController` line ~109). Read-only; leave it.

## 3. Offline sales design

### 3.1 Data (migration `V123__shop_offline_sales.sql`, agent B)

```sql
CREATE SEQUENCE shop_offline_sale_no_seq START 1;

CREATE TABLE shop_offline_sales (
    id              UUID PRIMARY KEY,
    sale_no         BIGINT NOT NULL,
    sale_code       VARCHAR(16) NOT NULL,
    sold_on         DATE NOT NULL,
    buyer_name      VARCHAR(120) NULL,
    buyer_phone     VARCHAR(32) NULL,
    payment_method  VARCHAR(16) NOT NULL,
    note            VARCHAR(500) NULL,
    list_total      NUMERIC(12,2) NOT NULL,
    total           NUMERIC(12,2) NOT NULL,
    item_count      INT NOT NULL,
    created_by      UUID NOT NULL REFERENCES users (id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    voided_at       TIMESTAMPTZ NULL,
    voided_by       UUID NULL REFERENCES users (id),
    void_reason     VARCHAR(500) NULL,
    CONSTRAINT shop_offline_sales_code_unique UNIQUE (sale_code),
    CONSTRAINT shop_offline_sales_method_check CHECK (payment_method IN ('CASH', 'BKASH', 'NAGAD', 'CARD', 'OTHER')),
    CONSTRAINT shop_offline_sales_total_check CHECK (total >= 0 AND list_total >= 0 AND item_count > 0),
    CONSTRAINT shop_offline_sales_void_check CHECK (
        (voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL)
        OR (voided_at IS NOT NULL AND voided_by IS NOT NULL AND void_reason IS NOT NULL))
);

CREATE INDEX shop_offline_sales_sold_idx ON shop_offline_sales (sold_on DESC, created_at DESC);
CREATE INDEX shop_offline_sales_staff_idx ON shop_offline_sales (created_by, sold_on);

CREATE TABLE shop_offline_sale_items (
    id              UUID PRIMARY KEY,
    sale_id         UUID NOT NULL REFERENCES shop_offline_sales (id),
    book_id         UUID NULL REFERENCES shop_books (id),
    set_id          UUID NULL REFERENCES shop_sets (id),
    title           VARCHAR(300) NOT NULL,
    qty             INT NOT NULL,
    unit_price      NUMERIC(12,2) NOT NULL,
    list_price      NUMERIC(12,2) NOT NULL,
    line_total      NUMERIC(12,2) NOT NULL,
    position        INT NOT NULL,
    CONSTRAINT shop_offline_sale_items_one_check CHECK ((book_id IS NULL) <> (set_id IS NULL)),
    CONSTRAINT shop_offline_sale_items_qty_check CHECK (qty BETWEEN 1 AND 999),
    CONSTRAINT shop_offline_sale_items_price_check CHECK (unit_price >= 0 AND list_price >= 0 AND line_total >= 0)
);

CREATE INDEX shop_offline_sale_items_sale_idx ON shop_offline_sale_items (sale_id, position);
CREATE INDEX shop_offline_sale_items_book_idx ON shop_offline_sale_items (book_id);
CREATE INDEX shop_offline_sale_items_set_idx ON shop_offline_sale_items (set_id);

ALTER TABLE shop_stock_moves ADD COLUMN offline_sale_id UUID NULL REFERENCES shop_offline_sales (id);
ALTER TABLE shop_stock_moves DROP CONSTRAINT shop_stock_moves_reason_check;
ALTER TABLE shop_stock_moves ADD CONSTRAINT shop_stock_moves_reason_check CHECK (reason IN ('RECEIVED', 'DAMAGED', 'CORRECTION',
    'ORDER', 'CANCEL', 'RETURN', 'START', 'OFFLINE_SALE', 'OFFLINE_VOID'));
```

**Trap:** `shop_stock_moves.reason` is `VARCHAR(16)`. The reasons are exactly `OFFLINE_SALE` and `OFFLINE_VOID` (12 characters).
Never `OFFLINE_SALE_VOID` (17 characters, too long).

`sale_code` is `"OFS-" + String.format("%06d", saleNo)`, for example `OFS-000123`. `saleNo` comes from
`select nextval('shop_offline_sale_no_seq')` before the insert.

### 3.2 Rules
- **Who may do it:** every endpoint needs `SHOP_ORDERS`, which the Master Admin and System Admins already hold.
- **Lines:**
  - 1 to 50 lines;
  - each line has exactly one of `bookId` or `setId`;
  - the same book or set may not appear twice (refuse `offlineLineRepeated`);
  - `qty` 1 to 999;
  - `unitPrice` 0 to 999999.99, at most 2 decimals.
- **Allowed items:** any book or set that is **not deleted** (drafts and hidden ones may be sold: it is the physical shop).
- **List price:** for a book, the price a visitor sees right now: `pricing.prices(List.of(bookId), pricing.context(null))`, field
  `price()`, with sale and discount campaigns included and no student price. For a set, `shop_sets.price`. The saved `list_price` is
  that value at the time of the sale.
- **Sale date (`soldOn`):** not after today in Dhaka, and not more than 365 days back (refuse `offlineDateRange`). The stock moves
  happen when the sale is saved, whatever the date.
- **Stock:**
  - every line becomes "copies per book": a book line gives its own qty, and a set line gives qty of **each** non-deleted book in
    `shop_set_books`;
  - books are locked in id order (`TreeMap`), as `ShopOrderTx.stockShortFor` does;
  - if any **counted** book (`stock_qty` not null) has fewer copies than needed, refuse `offlineStockShort` and save nothing;
  - books without a count (`stock_qty` null) are never short and get no stock move (`ShopStock.move` already skips them).
- **Saving:**
  - one transaction: header, lines, then one `ShopStock.move(bookId, -copies, "OFFLINE_SALE", null, saleId, note, actor)` per book;
  - an audit row `SHOP_OFFLINE_SALE_CREATED`, entity type `SHOP_OFFLINE_SALE`.
- **Void:**
  - needs a reason (1 to 500 characters); voiding twice refuses `offlineAlreadyVoid`;
  - gives back exactly what the sale's stock moves took: the sum of `delta` per book where `offline_sale_id = sale`, the same pattern
    as `ShopOrderTx.giveStock`; deleted books are skipped;
  - writes the moves with reason `OFFLINE_VOID`, and an audit row `SHOP_OFFLINE_SALE_VOIDED`.
- **No delete endpoint at all.**

### 3.3 API (agent B builds it; agents D, E, F and C use it)

All under `/api/v1/staff/shop/offline-sales`. JSON field names are exact.

| Method and path | Body or query | Returns |
|---|---|---|
| `POST /api/v1/staff/shop/offline-sales` | `{ soldOn: "YYYY-MM-DD", buyerName?: string, buyerPhone?: string, paymentMethod: "CASH"\|"BKASH"\|"NAGAD"\|"CARD"\|"OTHER", note?: string, lines: [{ bookId?: uuid, setId?: uuid, qty: int, unitPrice: number }] }` | `OfflineSale` |
| `GET /api/v1/staff/shop/offline-sales` | `from`, `to` (YYYY-MM-DD, optional), `method` (optional), `staff` (uuid, optional), `q` (code, buyer, phone or line title, optional), `status` = `ALL` (default) \| `ACTIVE` \| `VOID`, `page` (0-based), `size` (default 50, max 100) | `OfflineSalePage` |
| `GET /api/v1/staff/shop/offline-sales/{id}` | none | `OfflineSale` |
| `POST /api/v1/staff/shop/offline-sales/{id}/void` | `{ reason: string }` | `OfflineSale` |
| `GET /api/v1/staff/shop/offline-sales/{id}/receipt.pdf` | none | `application/pdf` |
| `GET /api/v1/staff/shop/offline-sales.csv` | the list filters, no paging | `text/csv` (UTF-8 with BOM) |
| `GET /api/v1/staff/shop/offline-sales/cash-summary` | `from`, `to` (required, at most 92 days apart) | `CashRow[]` |
| `GET /api/v1/staff/shop/offline-sales/price` | `bookId` or `setId` (exactly one) | `OfflinePrice` |
| `GET /api/v1/staff/shop/offline-sales/staff` | none | `StaffName[]` (active Master and System Admins, for the filter) |

```text
OfflineSale     { id, saleCode, soldOn, buyerName, buyerPhone, paymentMethod, note, listTotal, total, itemCount,
                  createdById, createdByName, createdAt, voidedAt, voidedByName, voidReason,
                  lines: OfflineLine[] }
OfflineLine     { id, bookId, setId, title, qty, unitPrice, listPrice, lineTotal }
OfflineSalePage { items: OfflineSaleRow[], page, size, total,
                  totals: { count, amount, byMethod: { CASH, BKASH, NAGAD, CARD, OTHER } } }   // totals skip void sales
OfflineSaleRow  { id, saleCode, soldOn, buyerName, paymentMethod, total, itemCount, createdByName, voided }
CashRow         { soldOn, staffId, staffName, paymentMethod, count, amount }                    // void sales skipped
OfflinePrice    { bookId, setId, title, listPrice, stockQty, counted }
                  // stockQty: the book's count, or for a set the smallest count of its counted books;
                  // null when nothing is counted; counted = stockQty != null
StaffName       { id, name }
```

- **Money:** numbers in JSON (`BigDecimal`), as the rest of the shop API.
- **Dates:** `soldOn` is a `LocalDate`. `createdAt` and `voidedAt` are ISO instants, as `Instant` serialises elsewhere.
- **Staff names:** `admin_profiles.full_name` (see `ShopStockService` around line 96 for the pattern).
- **New refusal keys** (`ShopErrors.refuse(key)`; agent D adds their text to the web's `shopErrors.ts`):
  `offlineLineRepeated`, `offlineDateRange`, `offlineStockShort`, `offlineAlreadyVoid`, `offlineNoLines`.
  Plain field validation uses `ShopSupport.validation(field, message)`, as the other shop services do.

### 3.4 Where offline sales show up
| Place | Agent |
|---|---|
| Offline Sales pages: list, new sale, detail with void and receipt, cash summary | D |
| Bookstore overview: offline sales for today, 7 and 30 days next to online; top sellers count offline copies | E |
| Stock history: the reasons "Offline sale" and "Offline sale void", with the sale code | E |
| Finance: income source `OFFLINE_BOOK_SALES` (Master only, as Finance is) | E |
| Book editor: "Sold: X online, Y offline" and "Last changed by … on …" | F |
| Notifications: the void alert and the daily summary | C |

## 4. Notifications

**Today:** one `staff_notifications` table and a fixed list of kinds in code (`StaffNotificationKind`).
- Area tabs come from the kind's prefix (`StaffNotificationGroup.of`).
- Tasks clear themselves through a `task_key` (`StaffTasks`, `StaffNotificationWriter.complete`).
- The bell checks every 2 minutes; a nightly cleanup runs; there is no email.
- **A new kind needs no migration** (`kind VARCHAR(40)`).

**Gaps found:**
- the library has only `BOOK_ORDER_NEW` and `BOOK_STOCK_LOW`;
- a "refund due" order event tells no one;
- a pending review tells no one;
- the Master Admin can't see staff money or settings actions;
- there is no daily picture of money in;
- offline sales aren't covered.

**Kept as is:** the engine, polling, cleanup, the three retired `OFFLINE_CLASSES_*` / `OFFLINE_ENTRIES_DECIDED` kinds (they only render
old rows), no email, and what Instructors receive.

### 4.1 New kinds (agent C)

| Kind | To | Task? | Payload (exact keys) | Link |
|---|---|---|---|---|
| `BOOK_REFUND_DUE` | Master + System Admins | yes `book-refund:{orderId}`; cleared when a refund is recorded on the order | `orderNo`, `amount` (paid) | `/staff/bookstore/orders/{orderId}` |
| `BOOK_REVIEW_WAITING` | Master + System Admins | yes `book-review:{reviewId}`; cleared on approve, hide or delete | `bookTitle`, `rating` | `/staff/bookstore/reviews` |
| `ACTIVITY_BOOK_REFUND` | Master Admins except the actor | no | `personName`, `orderNo`, `amount` | `/staff/bookstore/orders/{orderId}` |
| `ACTIVITY_OFFLINE_SALE_VOIDED` | Master Admins except the actor | no | `personName`, `saleCode`, `amount`, `reason` | `/staff/bookstore/offline-sales/{saleId}` |
| `ACTIVITY_BOOK_PRICE` | Master Admins except the actor | no | `personName`, `title`, `previousListPrice`, `listPrice`, `previousSalePrice`, `salePrice`, `previousStudentPrice`, `studentPrice` | `/staff/bookstore/books/{bookId}` |
| `ACTIVITY_SET_PRICE` | Master Admins except the actor | no | `personName`, `title`, `previousPrice`, `price` | `/staff/bookstore/sets/{setId}` |
| `ACTIVITY_BULK_PRICE` | Master Admins except the actor | no | `personName`, `count`, `percent` (null for "clear sale") | `/staff/bookstore/books` |
| `ACTIVITY_DISCOUNT` | Master Admins except the actor | no | `personName`, `title`, `change` (`CREATED`\|`UPDATED`) | `/staff/bookstore/discounts` |
| `ACTIVITY_SHOP_SETTINGS` | Master Admins except the actor | no | `personName`, `what` (`SETTINGS`\|`COURIER`\|`COD_BLOCK`) | `/staff/bookstore/settings` |
| `ACTIVITY_DAILY_SUMMARY` | every Master Admin | no | `date`, `income`, `examSales`, `courseSales`, `bookSales`, `offlineBookSales`, `offlineSaleCount`, `refunds`, `booksPublished`, `restockWaiting` | `/staff/finance` |

**Payload trap:** `StaffNotificationWriter.checkPayload` refuses any key containing `account`, `bank`, `routing`, `wallet`, `iban`,
`card` or `password`, and any text with 9 or more digits in a row. So:
- never split the summary by payment method (a `card…` key is refused);
- pass every free text (titles, names, reasons) through `StaffNotificationWriter.fitText`;
- never put a phone number in a payload.

### 4.2 New area
`StaffNotificationGroup` gets `ACTIVITY` (placed before `OTHER`). `of(kind)` returns `ACTIVITY` for kinds starting with
`ACTIVITY_`. That check must come **before** the other prefixes. The web adds an "Activity" tab, shown only when the person has a
notification in it (only Master Admins will).

### 4.3 Daily summary
- **Job:** `StaffDailySummaryJob` in `staffnotifications`, `@Scheduled(cron = "0 0 9 * * *", zone = "Asia/Dhaka")`, guarded by
  `@Value("${app.exam-jobs.scheduled:true}")`, like `NoticeCleanupJob`.
- **Period:** yesterday in Dhaka.
- **Money figures:** from `FinanceService.summary(date, date, null, null)` source totals:
  - `examSales` = `ONLINE_ORDERS`;
  - `courseSales` = `COURSE_PAYMENTS`;
  - `bookSales` = `BOOK_SALES`;
  - `offlineBookSales` and `offlineSaleCount` = the total and count of source `"OFFLINE_BOOK_SALES"`, read **by string**, because agent
    E adds that source in parallel and it is 0 until then;
  - `refunds` = `COURSE_REFUNDS` + `BOOK_REFUNDS`;
  - `income` = the summary's income.
- **Other figures:**
  - `booksPublished` = audit rows yesterday with action `SHOP_BOOK_PUBLISHED` or `SHOP_SET_PUBLISHED`;
  - `restockWaiting` = the open back-in-stock requests (read the table `ShopOverviews.waiting` uses).
- **Skip the day** when `income`, `refunds` and `booksPublished` are all zero.
- **Dedupe key:** `ACTIVITY_DAILY_SUMMARY:{masterId}:{date}`.

### 4.4 Library activity page (agent F)
- **Page:** `/staff/bookstore/activity`, Master Admin only (`AUDIT_READ`).
- **Contents:** every `audit_log` row whose action starts with `SHOP_`, newest first, with the staff member's name and the item's
  title, filtered by date range, staff member and item type.
- **Book editor:** shows "Last changed by {name} on {date}" from the same log.

## 5. Waves, agents, file ownership

Every agent works in **its own git worktree on its own branch**, made by the orchestrator from `feat/client-ui-dec`. The orchestrator
merges each branch back into `feat/client-ui-dec` in the order shown. Within a wave, no two agents own the same file.

```text
W0  orchestrator  scaffold on feat/client-ui-dec (W0-SCAFFOLD.md), commit
W1  agent A  (permissions, API + web)         ║  agent B  (offline sales API + V123)
    merge A, then B into feat/client-ui-dec; compile + tsc + eslint; apply V123 on the sample DB by starting the API
W2  agent C  (notifications)  ║  agent D  (offline sales web)  ║  agent E  (overview, stock, finance)  ║  agent F  (activity page + book facts)
    merge D, E, F, then C; compile + tsc + eslint
W3  orchestrator  browser check (section 8), fixes, status, memory
```

| Agent | Stage | Branch / worktree | Owns (may edit) |
|---|---|---|---|
| A | M1 permissions | `feat/sl-a` / `F:\cc-wt\sl-a` | `Permissions.java` (add one constant); `ShopPermissionContributor.java`; the delete checks and comments in `ShopBookService`, `ShopSetService`, `ShopTaxonomyService`, `ShopWriterService`, `ShopReviewModerationService`, `StaffStorefrontController`, `StaffStorefrontService` (comment only), `ShopDiscountService`, `ShopCouriers`, `ShopCodBlocks`, `ShopOrderRules` (comment only), `ShopSettings` (comment only); web `shop-can.ts`, `shop-caps.ts`, and the delete gates in `book-editor-parts.tsx`, `set-editor.tsx`, `reviews-page.tsx`, `storefront-banners.tsx`, `storefront-sections.tsx`, `taxonomy-page.tsx`, `writers-page.tsx`, `discounts-page.tsx`, `customer-detail.tsx` (no i18n changes) |
| B | M2 offline API | `feat/sl-b` / `F:\cc-wt\sl-b` | new `V123__shop_offline_sales.sql`; new package `api/.../shop/offline/`; `ShopStock.java` (one new overload) |
| C | M5 notifications | `feat/sl-c` / `F:\cc-wt\sl-c` | `staffnotifications/*` (Kind, Group, Tasks, new `StaffDailySummaryJob`); `ShopNotices.java`; the notify calls in `ShopOrderTx`, `ShopStaffOrderTx`, `ShopReviewService`, `ShopReviewModerationService`, `ShopBookService`, `ShopSetService`, `ShopBookBulkService`, `ShopDiscountService`, `ShopSettingsController`, `ShopCouriers`, `ShopCodBlocks`, `shop/offline/OfflineSaleService` (void only); web `notification-text.ts`, `notifications-page.tsx`, `lib/api/exam/staff-notifications.ts`, i18n `staffNotifications.ts` (en, bn) |
| D | M3 offline web | `feat/sl-d` / `F:\cc-wt\sl-d` | new `web/src/components/shop/admin/offline/*`; new routes under `web/src/app/(staff)/staff/bookstore/offline-sales/`; new `web/src/lib/api/shop/admin-offline.ts`; i18n `shopOffline.ts` (en, bn; made by W0) and `shopErrors.ts` (en, bn: add the 5 keys only) |
| E | M4 integration | `feat/sl-e` / `F:\cc-wt\sl-e` | `ShopOverview.java`, `ShopOverviews.java`, `ShopStockService.java` (moves query and row), `FinanceService.java`; web `overview-page.tsx`, `stock-page.tsx`, `lib/api/shop/types.ts` (overview and stock move types only), `lib/api/exam/finance.ts`, `finance-theme.tsx`, `finance-entries-page.tsx`; i18n `finance.ts`, `shopAdmin.ts` (overview keys), `shopCatalogAdmin.ts` (stock reason keys) |
| F | M6 activity | `feat/sl-f` / `F:\cc-wt\sl-f` | new package `api/.../shop/activity/`; web `book-editor.tsx` (one facts line); new `web/src/components/shop/admin/activity/*`; new route `web/src/app/(staff)/staff/bookstore/activity/`; new `web/src/lib/api/shop/admin-activity.ts`; i18n `shopActivity.ts` (en, bn; made by W0) |

Shared files are settled **in W0 by the orchestrator** (nav entries, nav labels, new i18n namespaces registered in `index.ts`), so no
agent touches `staff-nav.ts`, `common.ts` or `index.ts`.

Overlap check: A and C both edit some shop services, and C edits `OfflineSaleService`, but always in a later wave than the first
owner, so the files are merged before C starts.

## 6. Rules for every agent (each brief repeats these)

1. **Work only in your worktree** (`F:\cc-wt\sl-<x>`). Never touch `F:\coaching-center-platform` or `F:\cc-wt\cui-main`.
2. **Edit only the files your brief lists.** If you think another file must change, stop and write it in your report instead.
3. **Run no tests** (no `mvnw test`, `verify`, vitest, playwright). Start no servers. Touch no database. Run no migration.
4. **Allowed checks:**
   - API: `cd api && ./mvnw -q -o compile` (Git Bash) must print nothing and exit 0;
   - web: `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"` shows no errors in your files;
   - web: `npx eslint <your changed files>` is clean.
5. **Never print or read secrets:** `api/.env`, passwords, keys. Never copy `.env` into your worktree.
6. **Git:**
   - commit on your branch only; never push, merge, rebase or reset;
   - end each commit message with the line `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
7. **Copy the house style** of the file you edit: tabs in Java; 2 spaces in TS; JavaDoc in plain English on every public type and method;
   records for DTOs; `JdbcTemplate`/`NamedParameterJdbcTemplate` with text blocks; `ShopSupport`/`ShopErrors` for errors.
8. **Translation text:**
   - `bn` files are the master type; every key you add to `bn` must be added to `en` with the same shape, and the other way round;
   - Bangla must be natural Bangla, matching words already used in the same file (for example "ক্যাটাগরি", "স্টক", "অর্ডার");
   - never a word-for-word translation.
9. **English UI text:** Title Case for headings and buttons; sentence case for help text.
10. **When stuck** after two honest tries on the same error, stop. Write the error and what you tried in your report.
11. **Finish with a report** at `docs/staff-library/reports/<X>.md` in your worktree, committed with your work:
    - what you did, file by file;
    - every place you left the brief, and why;
    - the check commands you ran, with their results;
    - open questions.

## 7. Orchestrator runbook

The orchestrator is the session that runs this plan. Use Opus; the agents are Haiku 5.5 at high effort.

1. **Read** this file, `W0-SCAFFOLD.md`, `ORCHESTRATOR-STATUS.md`, and every brief in `agents/`.
2. **W0:** do `W0-SCAFFOLD.md` in `F:\cc-wt\cui-main` and commit it on `feat/client-ui-dec`.
3. **Make the worktrees for a wave** (Git Bash):
   ```bash
   cd /f/cc-wt/cui-main
   git worktree add /f/cc-wt/sl-a -b feat/sl-a feat/client-ui-dec
   cmd //c mklink /J "F:\\cc-wt\\sl-a\\web\\node_modules" "F:\\cc-wt\\cui-main\\web\\node_modules"
   ```
   Repeat for each agent of the wave. The junction lets `tsc` and `eslint` run without a second install. Make W2's worktrees only
   **after** W1 is merged, so they start from the merged branch.
4. **Spawn the wave's agents in one message, in parallel:** `Agent` tool, `model: "haiku"`, `effort: "high"`,
   `subagent_type: "general-purpose"`. Use this prompt, with X and the path filled in:
   > You are agent X of the staff-library plan. Your worktree is F:\cc-wt\sl-x (branch feat/sl-x). First read
   > F:\cc-wt\sl-x\docs\staff-library\agents\X.md completely, then section 6 of F:\cc-wt\sl-x\docs\staff-library\PLAN.md. Follow the
   > brief step by step. Work only inside F:\cc-wt\sl-x. Do not run tests, servers or migrations. Commit on feat/sl-x and write your
   > report as the brief says. Your final message: the commit hashes, the files changed, and any open questions.
5. **When an agent finishes:**
   - read its report and `git -C /f/cc-wt/sl-x log --stat feat/client-ui-dec..feat/sl-x`;
   - review the diff against the brief;
   - fix small mistakes yourself on that branch, or send the agent back with `SendMessage`.
6. **Merge** in the wave's order: `git merge --no-ff feat/sl-x` on `feat/client-ui-dec` in `F:\cc-wt\cui-main`. After each wave run:
   - `./mvnw -q -o compile` in `api`;
   - `tsc` in `web`;
   - `eslint` on the changed web files.
   Fix what breaks.
7. **After W1:** restart the dev API on 8092 against `coaching_center_sample` (see memory `dev-server-start.md`), so Flyway applies V123.
   Check `select max(version) from flyway_schema_history` = 123. Shop env stays on: `SHOP_ENABLED=true`, and the web uses `NEXT_PUBLIC_SHOP=1`.
8. **Remove worktrees after their merge:**
   - `git worktree remove /f/cc-wt/sl-x` (remove the `node_modules` junction first with `cmd //c rmdir "F:\\cc-wt\\sl-x\\web\\node_modules"`; never delete the target);
   - `git branch -d feat/sl-x`.
9. **W3:** the browser check in section 8. Update `ORCHESTRATOR-STATUS.md` after every step, and the memory file
   `client-ui-requests-dec.md` at the end.

## 8. Browser check (W3, orchestrator)

Sample DB, dev API 8092, web 3000. Check as the Master Admin and as a **System Admin**. If there is no System Admin in the sample DB, make
one through the staff Admins page. Never print passwords.

1. **System Admin, catalogue:**
   - publish and hide a book;
   - change a published price;
   - make and switch off a discount;
   - no Delete button anywhere in the bookstore pages;
   - the delete API answers 403 (`DELETE /api/v1/staff/shop/writers/{id}`).
2. **System Admin, orders:** cancel, cash received, refund on a test order. Settings save. Add a COD block; **Unblock** is not shown.
3. **Offline sale:**
   - book line plus set line, a changed price, `BKASH`; the stock drops by the right copies (book and each set book), and stock history
     shows "Offline sale OFS-…";
   - a short-stock sale is refused with the message;
   - void with a reason: the stock comes back, the list shows Void, and the Master Admin gets the void alert;
   - receipt PDF opens; CSV downloads; the cash summary adds up.
4. **Overview:** online and offline figures; top sellers include offline copies. **Finance** (Master Admin) lists "Offline book sales".
5. **Notifications:**
   - a refund-due task appears for both admins, and clears when a refund is recorded;
   - a pending review task appears (set reviews to approval first), and clears on approve;
   - the Activity tab shows only for the Master Admin;
   - run the daily summary once by hand (call `StaffDailySummaryJob.run()` through a temporary test hook, **or** check its SQL by hand
     in psql; do not leave a hook in the code).
6. **Activity page** (Master Admin) lists the System Admin's actions with names; the book editor shows "Last changed by".
7. **Bangla and dark mode** on the new pages; phone width 375 has no sideways scroll.

## 9. Done means
- All waves merged on `feat/client-ui-dec`; API compiles; `tsc` and `eslint` clean on the changed files.
- The section 8 check passed, or each failure is written in `ORCHESTRATOR-STATUS.md`.
- Not pushed. No tests run. Release (shop stays off in production) waits for Shahriar.
