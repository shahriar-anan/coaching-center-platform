# Client round: contracts

The single source of truth for data, routes, shapes, rules and words. **An agent never changes this file.** If something here is wrong
or missing, the agent writes it under "Needs orchestrator" in its progress file and stops that part.

Paths are relative to the worktree root. Java base package `com.coachingcenter.api` (written `api/...` below for
`api/src/main/java/com/coachingcenter/api/...`). Money is `NUMERIC(12,2)` in the database, `BigDecimal` scale 2 in Java, `number` in JSON.
Dhaka dates are `YYYY-MM-DD`. The API omits null fields in JSON (web types mark them optional `?:`).

## 1. Migration `V124__client_round.sql` (written by the orchestrator in phase 0)

File `api/src/main/resources/db/migration/V124__client_round.sql`:

```sql
-- Client round, 22 Dec 2026 (docs/client-round/PLAN.md): offline sale discount and courier details, returns and refunds,
-- deletes with a snapshot, reversed online payments, new stock reasons.

-- 1. Offline sales: whole-sale discount and courier details. Existing sales get subtotal = total and no discount.
ALTER TABLE shop_offline_sales
    ADD COLUMN subtotal              NUMERIC(12,2) NULL,
    ADD COLUMN sale_discount         NUMERIC(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN sale_discount_percent NUMERIC(5,2)  NULL,
    ADD COLUMN ship_by_courier       BOOLEAN       NOT NULL DEFAULT FALSE,
    ADD COLUMN ship_name             VARCHAR(120)  NULL,
    ADD COLUMN ship_phone            VARCHAR(32)   NULL,
    ADD COLUMN ship_district         VARCHAR(60)   NULL,
    ADD COLUMN ship_area             VARCHAR(120)  NULL,
    ADD COLUMN ship_address          VARCHAR(300)  NULL,
    ADD COLUMN courier_id            UUID          NULL REFERENCES shop_couriers (id),
    ADD COLUMN collect_amount        NUMERIC(12,2) NULL;
-- subtotal stays nullable on purpose: the previous API (the rollback jar) inserts sales without it. Null = no whole-sale discount,
-- read as coalesce(subtotal, total).
UPDATE shop_offline_sales SET subtotal = total;
ALTER TABLE shop_offline_sales ADD CONSTRAINT shop_offline_sales_discount_check CHECK (
    sale_discount >= 0
    AND ((subtotal IS NULL AND sale_discount = 0)
         OR (subtotal IS NOT NULL AND sale_discount <= subtotal AND total = subtotal - sale_discount))
    AND (sale_discount_percent IS NULL OR (sale_discount_percent > 0 AND sale_discount_percent <= 100)));
ALTER TABLE shop_offline_sales ADD CONSTRAINT shop_offline_sales_courier_check CHECK (
    NOT ship_by_courier OR (ship_name IS NOT NULL AND ship_phone IS NOT NULL AND ship_district IS NOT NULL
        AND ship_address IS NOT NULL AND collect_amount IS NOT NULL AND collect_amount >= 0));

-- 2. Deletes: rows that point at a sale or an order go with it (lines, events, payments) or lose the link (stock moves, notices).
ALTER TABLE shop_offline_sale_items DROP CONSTRAINT shop_offline_sale_items_sale_id_fkey,
    ADD CONSTRAINT shop_offline_sale_items_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES shop_offline_sales (id) ON DELETE CASCADE;
ALTER TABLE shop_stock_moves DROP CONSTRAINT shop_stock_moves_offline_sale_id_fkey,
    ADD CONSTRAINT shop_stock_moves_offline_sale_id_fkey FOREIGN KEY (offline_sale_id) REFERENCES shop_offline_sales (id) ON DELETE SET NULL;
ALTER TABLE shop_stock_moves DROP CONSTRAINT shop_stock_moves_order_id_fkey,
    ADD CONSTRAINT shop_stock_moves_order_id_fkey FOREIGN KEY (order_id) REFERENCES shop_orders (id) ON DELETE SET NULL;
ALTER TABLE shop_order_items DROP CONSTRAINT shop_order_items_order_id_fkey,
    ADD CONSTRAINT shop_order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES shop_orders (id) ON DELETE CASCADE;
ALTER TABLE shop_order_events DROP CONSTRAINT shop_order_events_order_id_fkey,
    ADD CONSTRAINT shop_order_events_order_id_fkey FOREIGN KEY (order_id) REFERENCES shop_orders (id) ON DELETE CASCADE;
ALTER TABLE shop_payments DROP CONSTRAINT shop_payments_order_id_fkey,
    ADD CONSTRAINT shop_payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES shop_orders (id) ON DELETE CASCADE;
ALTER TABLE student_notices DROP CONSTRAINT student_notices_shop_order_id_fkey,
    ADD CONSTRAINT student_notices_shop_order_id_fkey FOREIGN KEY (shop_order_id) REFERENCES shop_orders (id) ON DELETE SET NULL;

-- 3. Returns and refunds, for an offline sale or an online order.
CREATE TABLE shop_returns (
    id              UUID PRIMARY KEY,
    offline_sale_id UUID NULL REFERENCES shop_offline_sales (id) ON DELETE CASCADE,
    order_id        UUID NULL REFERENCES shop_orders (id) ON DELETE CASCADE,
    reason          VARCHAR(24) NOT NULL,
    note            VARCHAR(500) NULL,
    refund_amount   NUMERIC(12,2) NOT NULL DEFAULT 0,
    refund_method   VARCHAR(16) NULL,
    refunded_on     DATE NOT NULL,
    created_by      UUID NOT NULL REFERENCES users (id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT shop_returns_one_check CHECK ((offline_sale_id IS NULL) <> (order_id IS NULL)),
    CONSTRAINT shop_returns_reason_check CHECK (reason IN ('CUSTOMER_RETURNED', 'COURIER_FAILED', 'PAYMENT_FAILED', 'DAMAGED', 'OTHER')),
    CONSTRAINT shop_returns_refund_check CHECK (refund_amount >= 0 AND (refund_amount = 0 OR refund_method IS NOT NULL)),
    CONSTRAINT shop_returns_method_check CHECK (refund_method IS NULL
        OR refund_method IN ('CASH', 'BKASH', 'NAGAD', 'CARD', 'BANK', 'SSLCOMMERZ', 'OTHER'))
);
CREATE INDEX shop_returns_sale_idx ON shop_returns (offline_sale_id);
CREATE INDEX shop_returns_order_idx ON shop_returns (order_id);
CREATE INDEX shop_returns_day_idx ON shop_returns (refunded_on);

CREATE TABLE shop_return_items (
    id              UUID PRIMARY KEY,
    return_id       UUID NOT NULL REFERENCES shop_returns (id) ON DELETE CASCADE,
    book_id         UUID NULL REFERENCES shop_books (id),
    set_id          UUID NULL REFERENCES shop_sets (id),
    offline_item_id UUID NULL REFERENCES shop_offline_sale_items (id) ON DELETE CASCADE,
    title           VARCHAR(300) NOT NULL,
    qty             INT NOT NULL,
    restock         BOOLEAN NOT NULL,
    CONSTRAINT shop_return_items_one_check CHECK ((book_id IS NULL) <> (set_id IS NULL)),
    CONSTRAINT shop_return_items_qty_check CHECK (qty BETWEEN 1 AND 999)
);
CREATE INDEX shop_return_items_return_idx ON shop_return_items (return_id);

-- 4. What a delete removed, for the Master Admin's records.
CREATE TABLE shop_deleted_records (
    id              UUID PRIMARY KEY,
    kind            VARCHAR(16) NOT NULL,
    record_id       UUID NOT NULL,
    code            VARCHAR(16) NOT NULL,
    total           NUMERIC(12,2) NOT NULL,
    stock_returned  BOOLEAN NOT NULL,
    snapshot        JSONB NOT NULL,
    deleted_by      UUID NOT NULL REFERENCES users (id),
    deleted_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT shop_deleted_records_kind_check CHECK (kind IN ('OFFLINE_SALE', 'ONLINE_ORDER'))
);
CREATE INDEX shop_deleted_records_record_idx ON shop_deleted_records (record_id);

-- 5. An online payment marked as reversed (the money did not stay with the shop).
ALTER TABLE shop_payments DROP CONSTRAINT shop_payments_status_check;
ALTER TABLE shop_payments ADD CONSTRAINT shop_payments_status_check
    CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REVERSED'));
ALTER TABLE shop_payments
    ADD COLUMN reversed_at  TIMESTAMPTZ NULL,
    ADD COLUMN reversed_by  UUID NULL REFERENCES users (id),
    ADD COLUMN reverse_note VARCHAR(500) NULL;

-- 6. Stock move reasons: lost copies, offline returns, and deletes.
ALTER TABLE shop_stock_moves DROP CONSTRAINT shop_stock_moves_reason_check;
ALTER TABLE shop_stock_moves ADD CONSTRAINT shop_stock_moves_reason_check CHECK (reason IN ('RECEIVED', 'DAMAGED', 'CORRECTION', 'LOST',
    'ORDER', 'CANCEL', 'RETURN', 'START', 'OFFLINE_SALE', 'OFFLINE_VOID', 'OFFLINE_RETURN', 'SALE_DELETED', 'ORDER_DELETED'));
```

Courses need no migration (the draft is JSONB). Settings need none (`site_settings` rows `shop.*`).

## 2. Shared Java helpers (written by the orchestrator in phase 0; agents call them, never change them)

### 2.1 `api/shop/ShopReturns.java` (`@Component`, `JdbcTemplate`)

```java
public static final List<String> REASONS = List.of("CUSTOMER_RETURNED", "COURIER_FAILED", "PAYMENT_FAILED", "DAMAGED", "OTHER");
public static final List<String> METHODS = List.of("CASH", "BKASH", "NAGAD", "CARD", "BANK", "SSLCOMMERZ", "OTHER");

/** One returned line as stored. Exactly one of bookId/setId. offlineItemId only for offline sales. */
public record Line(UUID bookId, UUID setId, UUID offlineItemId, String title, int qty, boolean restock) {}

/** A stored return, as the detail pages show it. */
public record View(UUID id, String reason, String note, BigDecimal refundAmount, String refundMethod, LocalDate refundedOn,
        String byName, Instant at, List<Line> lines) {}

/** Inserts the return and its lines (no stock moves, no checks). Returns the new id. Exactly one of saleId/orderId. */
public UUID insert(UUID saleId, UUID orderId, String reason, String note, BigDecimal refundAmount, String refundMethod,
        LocalDate refundedOn, List<Line> lines, UUID actorId);

/** The returns of a sale or an order, oldest first. */
public List<View> forSale(UUID saleId);
public List<View> forOrder(UUID orderId);

/** Copies already returned, per offline line id. */
public Map<UUID, Integer> returnedByOfflineItem(UUID saleId);
/** Copies already returned on an order, per "B:<bookId>" or "S:<setId>" key. */
public Map<String, Integer> returnedByOrderLine(UUID orderId);

/** Refunds already recorded (sum of refund_amount). */
public BigDecimal refundedForSale(UUID saleId);
public BigDecimal refundedForOrder(UUID orderId);

/** Checks reason, note (required for OTHER, max 500), method (required when amount > 0) and date (not in the future, Dhaka).
 *  Throws ShopSupport.validation(field, message). Returns the trimmed note or null. */
public String checkHead(String reason, String note, BigDecimal refundAmount, String refundMethod, LocalDate refundedOn);
```

### 2.2 `api/shop/ShopDeletes.java` (`@Component`)

```java
/** A book and the copies of it still out with a sale or an order (book still in the catalogue). */
public record CopiesOut(UUID bookId, String title, int qty) {}

/** Copies still out: -sum(delta) of the stock moves of that sale / order per book, joined to shop_books where deleted_at is null,
 *  keeping qty > 0. Books without a count have no moves, so they never appear. */
public List<CopiesOut> copiesOutForSale(UUID saleId);
public List<CopiesOut> copiesOutForOrder(UUID orderId);

/** Writes the stock moves of a delete: restock -> +qty per book; otherwise delta 0 per book. Reason SALE_DELETED or ORDER_DELETED,
 *  note "<code> deleted" or "<code> deleted, copies not returned". Uses ShopStock.move with the sale/order id (the link empties
 *  when the row is deleted). */
public void stockForDelete(List<CopiesOut> copies, boolean restock, boolean offline, UUID recordId, String code, UUID actorId);

/** Saves the snapshot row. snapshot is any object; it is stored as JSON with the app's ObjectMapper. */
public void snapshot(String kind, UUID recordId, String code, BigDecimal total, boolean stockReturned, Object snapshot, UUID actorId);
```

### 2.3 `api/shop/ShopErrors` keys added by the orchestrator in phase 0 (web text in `shopErrors.ts`, section 6)

`returnNothing` (no copies and no refund), `returnTooMany` (more copies than are left), `refundTooHigh` (exists; reused),
`returnCancelled` (sale is cancelled), `returnNotAllowed` (order status does not allow it), `slipNoCourier`, `slipTooMany`,
`paymentNotPaid` (nothing paid online to reverse), `writerNameMissing`, `discountTooHigh`, `courierMissing`.

## 3. API routes

All staff routes need a signed-in staff user; the permission is named per route. `SHOP_DELETE` = Master Admin only.
Refusals: 409 `shopErrors.<key>`; field errors: 400 with `field`.

### 3.1 Offline sale create (A1): `POST /api/v1/staff/shop/offline-sales` (SHOP_ORDERS), extended

Input `OfflineSaleInput` gains two optional fields (records in `api/shop/offline/OfflineSales.java`):

```java
public record OfflineSaleInput(String soldOn, String buyerName, String buyerPhone, String paymentMethod, String note,
        List<OfflineLineInput> lines, OfflineDiscountInput saleDiscount, OfflineCourierInput courier) {}
/** kind PERCENT (value 0.01–100), AMOUNT (0–subtotal) or TOTAL (the new total, 0–subtotal). Null = no discount. */
public record OfflineDiscountInput(String kind, BigDecimal value) {}
/** Null = not sent by courier. */
public record OfflineCourierInput(String name, String phone, String district, String area, String addressLine, UUID courierId,
        BigDecimal collectAmount) {}
```

Rules: subtotal = sum of line totals (as today's `total`); the new API always writes `subtotal`; every read uses
`coalesce(subtotal, total)` (rows written by an older API have it null). PERCENT → discount = round(subtotal × value / 100, 2, HALF_UP),
`sale_discount_percent` = value. AMOUNT → value. TOTAL → subtotal − value. Discount outside 0..subtotal → `discountTooHigh`.
Courier: name (1–120), phone (normalised like checkout, 32), district (one of the 64; compare as checkout does), addressLine (1–300),
area (0–120), courierId (active courier or null), collectAmount (0..total; null → `courierMissing`).

Output `OfflineSale` (same record, new fields **appended at the end**, in this order):

```java
BigDecimal subtotal, BigDecimal saleDiscount, BigDecimal saleDiscountPercent, OfflineCourier courier,
String status, List<ShopReturns.View> returns, BigDecimal refunded
// OfflineCourier(String name, String phone, String district, String area, String addressLine, UUID courierId,
//                String courierName, BigDecimal collectAmount, Integer weightGrams)
// status: ACTIVE | CANCELLED | PARTLY_RETURNED | RETURNED
```

`OfflineLine` gains `int returnedQty` at the end. `OfflineSaleRow` gains `String status` at the end. `status`: CANCELLED when voided;
RETURNED when every copy of every line came back; PARTLY_RETURNED when some did; else ACTIVE.
`weightGrams` = sum over lines of book weight × qty (sets: each book's weight); null when no book has a weight.

### 3.2 Offline sale cancel (A1): `POST /offline-sales/{id}/void` unchanged (the UI calls it "Cancel sale").
A sale that already has returns **can** be cancelled. The cancel gives back only the copies still out (`ShopDeletes.copiesOutForSale`),
never every sold copy. Refunds already recorded stay as they are.

### 3.3 Offline sale delete (A1), SHOP_DELETE

- `GET /api/v1/staff/shop/offline-sales/{id}/delete-preview` → `DeletePreview`
  `{ "code": "OFS-000042", "copies": [{ "bookId": "…", "title": "…", "qty": 2 }], "paidUnrefunded": null }`
- `DELETE /api/v1/staff/shop/offline-sales/{id}?restock=true|false` → 204.
  Steps in one transaction: lock the sale (`for update`); copies = `copiesOutForSale`; `stockForDelete(copies, restock, true, …)`;
  snapshot = the `OfflineSale` detail; `snapshot("OFFLINE_SALE", id, code, total, restock && !copies.isEmpty(), detail, actor)`;
  `delete from shop_offline_sales where id = ?`; `audit.record("SHOP_OFFLINE_SALE_DELETED", "SHOP_OFFLINE_SALE", id)`.

### 3.4 Offline sale return (A1), SHOP_ORDERS

`POST /api/v1/staff/shop/offline-sales/{id}/returns` body `ReturnInput`, answer: the `OfflineSale`.

```java
public record ReturnInput(List<ReturnLineInput> lines, String reason, String note, BigDecimal refundAmount, String refundMethod,
        String refundedOn) {}
/** Offline: lineId = the offline line id. Online: bookId or setId of the order line. */
public record ReturnLineInput(UUID lineId, UUID bookId, UUID setId, int qty, boolean restock) {}
```
(`ReturnInput` and `ReturnLineInput` live in `api/shop/ShopReturns.java` as nested records, written in phase 0.)

Rules: sale not cancelled (`returnCancelled`); each qty ≥ 0 and ≤ sold − returned (`returnTooMany`); lines with qty 0 are ignored;
at least one copy or refund > 0 (`returnNothing`); refund ≤ total − refunded (`refundTooHigh`); `checkHead`.
Stock, per returned line (a set line = each of its books × qty; books deleted from the catalogue are skipped):
- **restock** → `ShopStock.move(book, +qty, "OFFLINE_RETURN", null, saleId, code, actor)`;
- **written off** → the same `+qty OFFLINE_RETURN` move linked to the sale, **then** `ShopStock.move(book, −qty, "DAMAGED", null, null,
  code + " returned damaged", actor)` with **no** sale link. Net stock is unchanged, history shows both, and the copies no longer count as
  "still out" with the sale (so a later cancel or delete never puts written-off copies back).
Audit `SHOP_OFFLINE_SALE_RETURNED`.
Refund pre-fill (web only, for the form): line unit paid = `lineTotal / qty × (1 − saleDiscount / subtotal)`, rounded to 2.

### 3.5 Offline extras (A1)

- List CSV adds columns `Subtotal,Sale discount,Refunded,Status` after `Total`.
- Cash summary (`/cash-summary`) stays exactly as it is (a sales-only array). Decision 23 Dec: no `refunds` key; offline refunds show in Finance (`OFFLINE_BOOK_REFUNDS`).
- Receipt PDF (`ShopOfflineReceiptPdf`): after the lines: Subtotal; "Discount on the whole sale (10%)" or "(৳50)" when > 0; Total;
  then each return: date, copies, refund. A cancelled sale still prints VOID.
- Finance (`api/finance/FinanceService.java`): new source **`OFFLINE_BOOK_REFUNDS`** (expense), added to the constants list and the
  `BOOK_PARTS` map:
  `select 'OFFLINE_BOOK_REFUNDS' as source, r.refunded_on as paid_on, 'Offline book refund ' || s.sale_code as description,
   r.refund_amount as amount, 'EXPENSE' as direction, s.sale_code as reference, r.id as id, cast(null as uuid) as batch_id
   from shop_returns r join shop_offline_sales s on s.id = r.offline_sale_id
   where r.refund_amount > 0 and r.refunded_on between ? and ?`.
  Copy exactly how `BOOK_REFUNDS` is registered (every list it appears in, including any switch-off filter).

### 3.6 Online order delete, return, reverse (A2)

`ShopStaffOrder` gains at the end: `List<ShopReturns.View> returns, List<Returnable> returnable, BigDecimal paidOnline`
where `Returnable(UUID bookId, UUID setId, String title, int sold, int returned, BigDecimal unitPrice)`.
`nextActions` may now contain `RETURN_REFUND`, `DELETE`, `REVERSE_PAYMENT` (after the permission filter).

- **RETURN_REFUND** allowed when: (status in (SHIPPED, DELIVERED) and some copy is not yet returned) **or** paid − refunded > 0 in any
  status. Permission SHOP_ORDERS. "paid" is the order's `paid` column (cash received on delivery is already added to it).
- **Copies can come back only on SHIPPED or DELIVERED orders.** In every other status (cancelled, expired, returned by the old action,
  not yet shipped) the stock is already back or was never taken: the API sends `returnable: []` and refuses any line (`returnNotAllowed`);
  only a refund is possible.
- **DELETE**: any status. SHOP_DELETE.
- **REVERSE_PAYMENT**: the order has a `shop_payments` row with status PAID. SHOP_DELETE.

Routes:
- `GET /api/v1/staff/shop/orders/{id}/delete-preview` (SHOP_DELETE) → `DeletePreview` with `paidUnrefunded` =
  max(0, sum of PAID online payments − refund_amount) or null when 0.
- `DELETE /api/v1/staff/shop/orders/{id}?restock=true|false` (SHOP_DELETE) → 204. Same steps as 3.3 with `copiesOutForOrder`,
  kind `ONLINE_ORDER`, audit `SHOP_ORDER_DELETED`, then `delete from shop_orders where id = ?` (the cascade removes lines, events,
  payments, returns; moves and notices keep their rows). Also `notices.done(...)` for the order's open staff tasks (`StaffTasks.bookOrder(id)`,
  `StaffTasks.bookRefund(id)`).
- `POST /api/v1/staff/shop/orders/{id}/returns` (SHOP_ORDERS) body `ReturnInput` (lines by bookId/setId) → `ShopStaffOrder`.
  Rules: RETURN_REFUND allowed (`returnNotAllowed`); lines only on SHIPPED/DELIVERED (`returnNotAllowed`); qty ≤ sold − returned
  (`returnTooMany`); `returnNothing`; refund ≤ paid − refunded (`paid` column, as the existing `refund()` reads `facts.paid()`) →
  `refundTooHigh`; `checkHead`.
  Stock per line (sets → each book; deleted books skipped): restock → `ShopStock.move(book, +qty, "RETURN", orderId, code, actor)`;
  written off → the same `+qty RETURN` move linked to the order, then `ShopStock.move(book, −qty, "DAMAGED", null, code + " returned damaged",
  actor)` with no order link (same reason as 3.4).
  When every copy has now come back and status is SHIPPED or DELIVERED → set status RETURNED, event `RETURN` (note = reason + note),
  and call the existing `blockAfterReturns` **unless** reason is COURIER_FAILED. Event `RETURN_ITEMS` with a one-line note listing copies.
  Refund > 0: `refund_amount = coalesce(refund_amount, 0) + amount`, `refund_note` = note or reason, event `REFUND`
  ("Refund <amount>: <method>"), `notices.done(StaffTasks.bookRefund(id))`, `notices.refundRecorded(id, amount, actor)`.
  Audit `SHOP_ORDER_RETURNED`.
- `POST /api/v1/staff/shop/orders/{id}/reverse-payment` (SHOP_DELETE) body `{ "note": "…" }` (1–500, required) → `ShopStaffOrder`.
  Every PAID payment of the order: status REVERSED, reversed_at/by/note. Order `paid` −= their sum, `due` += their sum (never below 0).
  Event `PAYMENT_REVERSED` with the note. Audit `SHOP_ORDER_PAYMENT_REVERSED`. Nothing paid → `paymentNotPaid`.
- The SSLCommerz IPN/return handler for a `tran_id` with no payment row must answer as for an unknown transaction. A2 reads the
  handler and confirms (no change expected); if it would throw a 500, make it log and answer as unknown.

### 3.7 Slips (A3), SHOP_ORDERS

`GET /api/v1/staff/shop/slips?sale=<uuid>` or `?orders=<uuid>,<uuid>` (1–50 ids; more → `slipTooMany`).

```json
{ "sender": { "name": "SYMAM LAW Bookstore", "phone": "01…", "address": "…" },
  "slips": [ { "code": "OFS-000042", "date": "2026-12-22",
               "recipient": { "name": "…", "phone": "…", "district": "Rajshahi", "area": "…", "addressLine": "…" },
               "courierName": "Steadfast", "collect": 450, "weightGrams": 900, "copies": 3,
               "lines": [ { "title": "…", "qty": 2 } ] } ] }
```
- Offline sale without courier → `slipNoCourier`. `collect` = `collect_amount`.
- Online order: recipient from the order address; `collect` = the order's `due` when payment kind is COD (else 0); `courierName` from
  the order's courier (null when not shipped yet); `weightGrams` as today's PDF slip computes it; date = order created (Dhaka).
  Pickup orders (no address) still get a slip with the recipient name and phone, district/address empty.

### 3.8 Settings (A3)

`ShopSettings.Values` gains, **at the end**: `String slipSenderName, String slipSenderPhone, String slipSenderAddress,
String refundPolicyEn, String refundPolicyBn`. DEFAULTS: `"SYMAM LAW Bookstore", "", "Binodpur Bazar, Motihar, Rajshahi", "", ""`.
Checks: name 1–120, phone 0–32, address 0–300, policies 0–4000 (plain text). The public `GET /api/v1/public/shop/info` adds
`refundPolicyEn` and `refundPolicyBn` (omitted when empty).

### 3.9 Attention counts (A3)

`GET /api/v1/staff/shop/attention` (SHOP_VIEW) →
`{ "toConfirm": 2, "toConfirmByPhone": 1, "toPack": 1, "toShip": 0, "refundsDue": 1, "outOfStock": 3, "lowStock": 2, "reviewsPending": 4 }`
- toConfirm / toConfirmByPhone / toPack / toShip: exactly the SQL of `ShopOverviews.needAction()` (placed, to_confirm, to_pack, to_ship).
- refundsDue: orders with status in (CANCELLED, RETURNED, EXPIRED) and paid > coalesce(refund_amount, 0).
- outOfStock / lowStock: as the overview counts them (counted books, published or not deleted, as `ShopOverviews` does).
- reviewsPending: shop reviews waiting for approval (the status `ShopReviewModerationService` lists as pending).

### 3.10 Stock and writers (A3)

- `POST /stock/adjust` accepts reason `LOST` (delta < 0, else field error "Lost copies are a negative number.").
- Writers: `WriterInput` names: at least one of nameEn / nameBn non-blank (else `writerNameMissing`); a blank one is stored as the
  other. Same rule for the CSV import if it creates writers.
- Activity (`ShopActivityService`): `entity_label` falls back to `(select d.code from shop_deleted_records d where d.record_id = a.entity_id
  order by d.deleted_at desc limit 1)` when the case gives null.

### 3.11 Courses (A4)

`LmsCourseDraft` gains, **at the end**: `Integer plannedClasses, Integer plannedExams, BigDecimal discountAmount`.
- Save and publish (`LmsDraftChecks`): plannedClasses and plannedExams required, 0–999 (`validation("plannedClasses", …)` /
  `("plannedExams", …)`; refusal key `plannedRequired` is not used: use field errors). discountPercent and discountAmount not both
  (`refuse("discountBoth")`); discountAmount 1 ≤ x < price, 2 decimals (`refuse("discountAmount")`).
- Instalment order: resolve each option's parts 2..n against today (`dueDate` as written; `dueDays` → today + days, without folding).
  From the **2nd** part on, each must be strictly later than the one before it (`refuse("partOrder")`). The 1st part (today) is not
  compared, so a course whose fixed dates have passed can still be saved; the web only warns about past dates.
- `LmsStanding.discounted(price, percent)` stays; add `discounted(price, percent, amount)` = amount != null ? price − amount : old rule.
- **Instalments never discounted:** `LearnCourseReader.options` and `LmsOrderQuote.buyFirst` (instalment path) call `resolveOption(option, null, today)`;
  the instalment quote's `discountPercent` is null.
- Full payment uses the amount when set: `LmsOrderQuote` FULL path and `LearnCourseReader.pricing` use `discounted(price, percent, amount)`.
  `pricing()` sets the view's `discountPercent` to `percent` or, for an amount, the display percent `max(1, round((price − effective) / price × 100))`.
  `discountActive` uses the same end date for both kinds (amount counts as "on" when set and the end date has not passed).
- `LearnViews.Card` gains at the end `Integer plannedClasses, Integer plannedExams` (from the live draft).
- `LmsChangeList` lists the three new fields like the others.
- 13 test files under `api/src/test` call `new LmsCourseDraft(...)`: add `null, null, null` at the end of each call (A4 does this).

## 4. Web types (orchestrator adds in phase 0)

`web/src/lib/api/shop/types.ts`:

```ts
export type ReturnReason = "CUSTOMER_RETURNED" | "COURIER_FAILED" | "PAYMENT_FAILED" | "DAMAGED" | "OTHER";
export type RefundMethod = "CASH" | "BKASH" | "NAGAD" | "CARD" | "BANK" | "SSLCOMMERZ" | "OTHER";
export type ReturnLineView = { bookId?: string | null; setId?: string | null; offlineItemId?: string | null; title: string; qty: number; restock: boolean };
export type ReturnView = { id: string; reason: ReturnReason; note?: string | null; refundAmount: number; refundMethod?: RefundMethod | null;
  refundedOn: string; byName?: string | null; at: string; lines: ReturnLineView[] };
export type ReturnInput = { lines: { lineId?: string; bookId?: string; setId?: string; qty: number; restock: boolean }[];
  reason: ReturnReason; note: string | null; refundAmount: number; refundMethod: RefundMethod | null; refundedOn: string };
export type DeletePreview = { code: string; copies: { bookId: string; title: string; qty: number }[]; paidUnrefunded?: number | null };
export type OfflineSaleStatus = "ACTIVE" | "CANCELLED" | "PARTLY_RETURNED" | "RETURNED";
export type OfflineCourier = { name: string; phone: string; district: string; area?: string | null; addressLine: string;
  courierId?: string | null; courierName?: string | null; collectAmount: number; weightGrams?: number | null };
export type OfflineDiscountInput = { kind: "PERCENT" | "AMOUNT" | "TOTAL"; value: number };
export type Returnable = { bookId?: string | null; setId?: string | null; title: string; sold: number; returned: number; unitPrice: number };
export type SlipSheet = { sender: { name: string; phone?: string; address?: string }; slips: Slip[] };
export type Slip = { code: string; date: string; recipient: { name: string; phone: string; district?: string; area?: string; addressLine?: string };
  courierName?: string | null; collect: number; weightGrams?: number | null; copies: number; lines: { title: string; qty: number }[] };
export type ShopAttention = { toConfirm: number; toConfirmByPhone: number; toPack: number; toShip: number; refundsDue: number;
  outOfStock: number; lowStock: number; reviewsPending: number };
```
Existing types gain: `OfflineSale` → `subtotal, saleDiscount, saleDiscountPercent?, courier?, status, returns, refunded`; `OfflineLine` →
`returnedQty`; `OfflineSaleRow` → `status`; `OfflineSaleInput` → `saleDiscount?: OfflineDiscountInput | null; courier?: …input… | null`;
`StaffOrder` (the staff order type) → `returns, returnable, paidOnline`; `StockMove.reason` → add `"LOST" | "OFFLINE_RETURN" | "SALE_DELETED" | "ORDER_DELETED"`;
`StockReason` → add `"LOST"`; `ShopSettings` → the five new fields; the public info type → `refundPolicyEn?, refundPolicyBn?`.

`web/src/lib/api/lms/types.ts`: `LmsCourseDraft` → `plannedClasses: number | null; plannedExams: number | null; discountAmount: number | null;`
course card type (the one with `classCount`) → `plannedClasses?: number | null; plannedExams?: number | null`.

## 5. Web routes and hooks

| Hook (file) | Route |
|---|---|
| `useOfflineDeletePreview(id, enabled)`, `useDeleteOfflineSale()` (`lib/api/shop/offline.ts` or where offline hooks live; W2) | 3.3 |
| `useOfflineReturn()` (W2) | 3.4 |
| `useOrderDeletePreview`, `useDeleteOrder`, `useOrderReturn`, `useReversePayment` (`lib/api/shop/admin-orders.ts`; W3) | 3.6 |
| `useSlips({ sale } | { orders })` (`lib/api/shop/slips.ts`, new; W3) | 3.7 |
| `useShopAttention(enabled)` (`lib/api/shop/attention.ts`, new; W5), refetch 30 s like `useStaffAttention` | 3.9 |

Pages (created as stubs by the orchestrator in phase 0, bodies by the owner):
- `web/src/app/(staff)/staff/bookstore/print/slips/page.tsx` → `<SlipsPrintPage />` from `components/shop/admin/print/slips-print-page.tsx` (W3).

## 6. Words

New message namespaces (files created and registered in `web/src/i18n/messages/index.ts` by the orchestrator in phase 0, filled by the owner):
`shopReturns` (W2 owns; W3 reads), `shopStock` (W2), `shopSlips` (W3), `staffAttention` (W5).
The Return/Refund dialog and the Delete dialog are **shared components** in `web/src/components/shop/admin/money/` (W2 builds them;
W3 uses them for orders with the props in W2's brief).

Fixed labels (use exactly; other text in the owner's natural style, Bangla never word-for-word; see memory "natural Bangla"):

| Key idea | English | Bangla |
|---|---|---|
| Cancel sale (was Void) | Cancel sale | বিক্রি বাতিল করুন |
| Cancelled pill | Cancelled | বাতিল |
| Delete sale / order | Delete sale / Delete order | বিক্রি মুছে ফেলুন / অর্ডার মুছে ফেলুন |
| Restock tick | Put the {count} copies back in stock | {count}টি কপি আবার স্টকে যোগ করুন |
| Return / Refund button | Return / Refund | ফেরত / রিফান্ড |
| Reasons | Customer returned it · Courier could not deliver · Payment did not go through · Damaged in transit · Other | ক্রেতা ফেরত দিয়েছেন · কুরিয়ার পৌঁছাতে পারেনি · পেমেন্ট সম্পন্ন হয়নি · পথে নষ্ট হয়েছে · অন্য কারণ |
| Back on shelf | Back on the shelf | আবার তাকে রাখা হবে |
| Partly returned / Returned | Partly returned / Returned | আংশিক ফেরত / ফেরত এসেছে |
| Mark payment reversed | Mark payment as reversed | পেমেন্ট ফেরত গেছে হিসেবে চিহ্নিত করুন |
| Courier slip | Courier slip / Print courier slip | কুরিয়ার স্লিপ / কুরিয়ার স্লিপ প্রিন্ট করুন |
| Send by courier | Send by courier | কুরিয়ারে পাঠানো হবে |
| Discount on the whole sale | Discount on the whole sale | পুরো বিক্রিতে ছাড় |
| Lost (stock) | Lost | হারিয়ে গেছে |
| Damaged (stock, changed) | Damaged | নষ্ট হয়েছে |
| Set the exact count | Set the exact count | সঠিক সংখ্যা লিখুন |
| Materials | Materials | ম্যাটেরিয়ালস (exists) |
| Bookstore | Bookstore | বুকস্টোর |
| Explanation (MCQ) | Explanation | ব্যাখ্যা |
| Correct answer | Correct answer | সঠিক উত্তর |
| If paid in full | if paid in full | একবারে পুরো টাকা দিলে |
| Number of classes / exams | Number of classes / Number of exams | ক্লাসের সংখ্যা / পরীক্ষার সংখ্যা |
| Needs your attention | Needs your attention | আপনার দেখা দরকার |

`shopErrors.ts` (en/bn) gets the 2.3 keys in phase 0 (orchestrator writes the text). `courses.ts` errors `partOrder`, `discountBoth`,
`discountAmount` are added by W1. `finance.ts` source `OFFLINE_BOOK_REFUNDS` ("Offline book refunds" / "অফলাইন বইয়ের রিফান্ড") by the orchestrator.
