# Agent B: offline book sales API (stage M2)

**Worktree:** `F:\cc-wt\sl-b` · **Branch:** `feat/sl-b` · **Wave:** W1 (in parallel with agent A, who changes shop permissions; you never touch their files).

## Goal
Staff record books sold in the physical shop. Saving a sale lowers the **same** stock the website uses. A sale can be voided with a
reason (stock comes back). There is no delete. You build the database migration and the API only; the web pages come later from
another agent, so the JSON shapes below must be **exact**.

## Rules (from PLAN.md section 6; read it too)
- Edit **only**:
  - the new `api/src/main/resources/db/migration/V123__shop_offline_sales.sql`;
  - new files under `api/src/main/java/com/coachingcenter/api/shop/offline/`;
  - one new file `api/src/main/java/com/coachingcenter/api/shop/orders/ShopOfflineReceiptPdf.java`;
  - one new overload in `api/src/main/java/com/coachingcenter/api/shop/ShopStock.java`.
- No tests, no servers, no database, no migrations run. Never read or print `api/.env`.
- Allowed check: `cd api && ./mvnw -q -o compile` (Git Bash). It must print nothing.
- Commit on `feat/sl-b` only, ending the message with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`. Never push, merge or reset.
- Stuck twice on the same error: stop and write it in your report.
- Java style: tabs, JavaDoc on every class and public method, records for DTOs, SQL in text blocks, `JdbcTemplate` or
  `NamedParameterJdbcTemplate`, errors through `ShopSupport.validation(field, message)` and `ShopErrors.refuse(key)`.

## Read these first (copy their patterns)
- `shop/ShopStock.java`: `move(...)` locks a book, refuses below zero, writes `shop_stock_moves`.
- `shop/orders/ShopOrderTx.java` lines ~300-360: `stockShortFor`, `takeStock`, `giveStock`, `stockNeeds` (sets give copies of each book).
- `shop/orders/ShopStaffOrders.java` around `csv(...)` (line ~216) and `shop/orders/ShopStaffOrdersController.java` (`pdf(...)`, `csv`).
- `shop/orders/ShopReceiptPdf.java` and `shop/orders/ShopPdfPen.java` (the PDF helpers are package-private, which is why your receipt
  class lives in `shop/orders`).
- `shop/catalog/ShopStockService.java` around line 96: how a staff name is read from `admin_profiles.full_name`.
- `shop/ShopPricing.java`: `context(null)` and `prices(ids, context)`.
- `shop/ShopAccess.java`: `access.require(Permissions.SHOP_ORDERS)`.

## Step 1: migration
Create `api/src/main/resources/db/migration/V123__shop_offline_sales.sql`. Start it with a two-line comment ("Offline book sales: a
sale, its lines, and the stock moves they make (docs/staff-library/PLAN.md)."). Then use the SQL in PLAN.md section 3.1,
**character for character**.

The new stock reasons are `OFFLINE_SALE` and `OFFLINE_VOID`. The column is `VARCHAR(16)`, so never write `OFFLINE_SALE_VOID`.

## Step 2: `ShopStock` overload
In `shop/ShopStock.java` add a second `move` that also takes `offlineSaleId`, and make the existing one call it:

```java
	/** As {@link #move(UUID, int, String, UUID, String, UUID)}, for a move made by an offline sale or its void. */
	@Transactional
	public void move(UUID bookId, int delta, String reason, UUID orderId, UUID offlineSaleId, String note, UUID actorId) {
		// the current body of move(...), with offline_sale_id added to the insert
	}
```
- The old 6-argument `move(bookId, delta, reason, orderId, note, actorId)` keeps its signature. Its body becomes one line:
  `move(bookId, delta, reason, orderId, null, note, actorId);`.
- The insert becomes
  `insert into shop_stock_moves (id, book_id, delta, after_qty, reason, order_id, offline_sale_id, note, created_by, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`.
- Nothing else in `ShopStock` changes.

## Step 3: DTOs (package `com.coachingcenter.api.shop.offline`)
One file per record, or nested records in one `OfflineSales.java` holder. Field names exactly:

```java
public record OfflineSaleInput(String soldOn, String buyerName, String buyerPhone, String paymentMethod, String note, List<OfflineLineInput> lines) {}
public record OfflineLineInput(UUID bookId, UUID setId, Integer qty, BigDecimal unitPrice) {}
public record OfflineVoidInput(String reason) {}

public record OfflineSale(UUID id, String saleCode, LocalDate soldOn, String buyerName, String buyerPhone, String paymentMethod, String note,
		BigDecimal listTotal, BigDecimal total, int itemCount, UUID createdById, String createdByName, Instant createdAt, Instant voidedAt,
		String voidedByName, String voidReason, List<OfflineLine> lines) {}
public record OfflineLine(UUID id, UUID bookId, UUID setId, String title, int qty, BigDecimal unitPrice, BigDecimal listPrice, BigDecimal lineTotal) {}
public record OfflineSaleRow(UUID id, String saleCode, LocalDate soldOn, String buyerName, String paymentMethod, BigDecimal total, int itemCount,
		String createdByName, boolean voided) {}
public record OfflineTotals(long count, BigDecimal amount, Map<String, BigDecimal> byMethod) {}
public record OfflineSalePage(List<OfflineSaleRow> items, int page, int size, long total, OfflineTotals totals) {}
public record CashRow(LocalDate soldOn, UUID staffId, String staffName, String paymentMethod, long count, BigDecimal amount) {}
public record OfflinePrice(UUID bookId, UUID setId, String title, BigDecimal listPrice, Integer stockQty, boolean counted) {}
public record StaffName(UUID id, String name) {}
```
- `byMethod` always holds all five keys `CASH`, `BKASH`, `NAGAD`, `CARD`, `OTHER`, in that order, using a `LinkedHashMap`. A missing
  method is `0`.
- `OfflineSaleInput.soldOn` is a string so you can return a clear validation error. Parse it with `LocalDate.parse`; on failure use
  `ShopSupport.validation("soldOn", "Use a date like 2026-12-19.")`.

## Step 4: `OfflineSaleService` (`@Service`)
Constructor-inject `JdbcTemplate`, `ShopAccess`, `ShopStock`, `ShopPricing`, `AuditRecorder`
(`com.coachingcenter.api.common.audit.AuditRecorder`), `ShopOfflineReceiptPdf`, `Clock`.
Use `ZoneId DHAKA = ZoneId.of("Asia/Dhaka")`. Constants:
- `METHODS = List.of("CASH", "BKASH", "NAGAD", "CARD", "OTHER")`;
- `MAX_LINES = 50`, `MAX_QTY = 999`, `MAX_PRICE = new BigDecimal("999999.99")`, `PAGE = 50`, `MAX_PAGE = 100`.

Every public method starts with `access.require(Permissions.SHOP_ORDERS);`.

### 4.1 `@Transactional public OfflineSale create(OfflineSaleInput input)`
Follow these steps in this order:
1. `input == null` → `ShopSupport.validation("lines", "Add at least one book.")`.
2. **Date:**
   - `soldOn` is required;
   - `today = LocalDate.now(clock.withZone(DHAKA))`;
   - if `soldOn.isAfter(today) || soldOn.isBefore(today.minusDays(365))` → `throw ShopErrors.refuse("offlineDateRange")`.
3. **Method:** `paymentMethod` trimmed and upper-cased must be in `METHODS`, else
   `ShopSupport.validation("paymentMethod", "Choose cash, bKash, Nagad, card or other.")`.
4. **Texts:**
   - `buyerName = ShopSupport.text(input.buyerName(), "buyerName", 120, false)`;
   - `buyerPhone = ShopSupport.text(input.buyerPhone(), "buyerPhone", 32, false)`;
   - `note = ShopSupport.text(input.note(), "note", 500, false)`.
   Read `ShopSupport.text` first to see what it returns for blank input (null).
5. **Lines:**
   - `lines` null or empty → `throw ShopErrors.refuse("offlineNoLines")`;
   - more than `MAX_LINES` → `ShopSupport.validation("lines", "Use at most 50 lines.")`.
   For each line `i`:
   - exactly one of `bookId` and `setId` → else `ShopSupport.validation("lines[" + i + "]", "Pick a book or a set.")`;
   - `qty` not null and 1..999 → else `validation("lines[" + i + "].qty", "Use 1 to 999.")`;
   - `unitPrice` not null, `>= 0`, `<= MAX_PRICE`, `scale() <= 2` after `stripTrailingZeros()` (treat a negative scale as 0) → else
     `validation("lines[" + i + "].unitPrice", "Use a price from 0 with at most 2 decimals.")`;
   - the same book id or the same set id twice → `throw ShopErrors.refuse("offlineLineRepeated")`.
6. **Load each item.** A missing item gives `ShopSupport.notFound()`.
   - Book: `select id, title from shop_books where id = ? and deleted_at is null`.
   - Set: `select id, title_en from shop_sets where id = ? and deleted_at is null`.
   - Title: the book `title`, or the set `title_en`.
   - List price: for books, one call `pricing.prices(bookIds, pricing.context(null))` and take `.get(id).price()`. For sets, `shop_sets.price`.
7. **Copies per book**, in a `TreeMap<UUID, Integer> need`:
   - a book line adds `qty` to its own id;
   - a set line adds `qty` to each book of
     `select sb.book_id from shop_set_books sb join shop_books b on b.id = sb.book_id and b.deleted_at is null where sb.set_id = ?`.
8. **Stock check under lock**, in `need` key order (the `TreeMap` order). For each book:
   `select stock_qty from shop_books where id = ? and deleted_at is null for update`. If the count is not null and smaller than the
   need → `throw ShopErrors.refuse("offlineStockShort")`. Check every book before writing anything.
9. **Numbers:**
   - `lineTotal = unitPrice × qty`;
   - `total` = the sum of line totals;
   - `listTotal` = the sum of `listPrice × qty`;
   - `itemCount` = the sum of `qty` over lines.
   Use `setScale(2, RoundingMode.HALF_UP)` on money.
10. **Insert:**
    - `saleNo = jdbc.queryForObject("select nextval('shop_offline_sale_no_seq')", Long.class)`;
    - `saleCode = "OFS-" + String.format("%06d", saleNo)`;
    - `id = UUID.randomUUID()`;
    - `actor = ShopSupport.actorId()`;
    - insert the header (`created_at` = `Timestamp.from(clock.instant())`), then the lines with `position` 0, 1, 2…
11. **Stock:** for each entry of `need`: `stock.move(bookId, -copies, "OFFLINE_SALE", null, id, saleCode, actor)`.
12. `audit.record("SHOP_OFFLINE_SALE_CREATED", "SHOP_OFFLINE_SALE", id);`
13. `return detail(id);`

### 4.2 `@Transactional(readOnly = true) public OfflineSale detail(UUID id)`
- **Header:**
  ```sql
  select s.*,
    (select ap.full_name from admin_profiles ap where ap.user_id = s.created_by) as created_by_name,
    (select ap.full_name from admin_profiles ap where ap.user_id = s.voided_by) as voided_by_name
  from shop_offline_sales s where s.id = ?
  ```
  None found → `ShopSupport.notFound()`.
- **Lines:** `select * from shop_offline_sale_items where sale_id = ? order by position`.
- A null name stays null.

### 4.3 `@Transactional public OfflineSale voidSale(UUID id, OfflineVoidInput input)`
1. `reason = ShopSupport.text(input == null ? null : input.reason(), "reason", 500, true)`.
2. `select voided_at, sale_code from shop_offline_sales where id = ? for update`. None found → `notFound()`; `voided_at` not null →
   `throw ShopErrors.refuse("offlineAlreadyVoid")`.
3. **Give back** what the sale took:
   ```sql
   select m.book_id, -sum(m.delta) as qty from shop_stock_moves m
   join shop_books b on b.id = m.book_id and b.deleted_at is null
   where m.offline_sale_id = ? group by m.book_id having sum(m.delta) < 0 order by m.book_id
   ```
   For each row: `stock.move(bookId, qty, "OFFLINE_VOID", null, id, saleCode, actor)`.
4. `update shop_offline_sales set voided_at = ?, voided_by = ?, void_reason = ? where id = ?`.
5. `audit.record("SHOP_OFFLINE_SALE_VOIDED", "SHOP_OFFLINE_SALE", id);`
6. `return detail(id);`

Another agent will later add one notification call at the end of `voidSale`. Keep the method easy to read and don't add other notices.

### 4.4 `@Transactional(readOnly = true) public OfflineSalePage list(Filter f, int page, int size)`
`public record Filter(LocalDate from, LocalDate to, String method, UUID staff, String q, String status)`. Build the SQL with
`NamedParameterJdbcTemplate` and add each condition only when its value is set:
- `s.sold_on >= :from`, `s.sold_on <= :to`;
- `s.payment_method = :method` (upper-cased; an unknown method → validation error on `method`);
- `s.created_by = :staff`;
- `status`: `ACTIVE` → `s.voided_at is null`, `VOID` → `s.voided_at is not null`, `ALL` or null → nothing, anything else →
  validation error on `status`;
- `q` (trimmed, if not blank): `(s.sale_code ilike :q or s.buyer_name ilike :q or s.buyer_phone ilike :q or exists (select 1 from
  shop_offline_sale_items i where i.sale_id = s.id and i.title ilike :q))`, with `:q = "%" + escaped + "%"`. Escape `%`, `_` and `\`
  with a backslash.

Then:
- **Order:** `s.sold_on desc, s.created_at desc`.
- **Paging:** `page < 0` → 0; `size < 1` → `PAGE`; `size > MAX_PAGE` → `MAX_PAGE`; then `limit :size offset :offset`.
- **`total`:** `count(*)` with the same conditions.
- **`totals`** use the same conditions **plus** `s.voided_at is null`:
  - `count(*)` and `coalesce(sum(s.total), 0)`;
  - then `select s.payment_method, coalesce(sum(s.total), 0) … group by s.payment_method` for `byMethod`.
- **Row:** `createdByName` from `admin_profiles` (as in 4.2); `voided = voided_at is not null`.

### 4.5 `public byte[] csv(Filter f)`
- Same conditions as `list`, no paging, at most 5000 rows.
- Copy the `ShopStaffOrders.csv` style: start with `"\uFEFF"`, use `\r\n` line ends, and copy its `cell(...)` quoting helper into your
  class.
- Header: `Sale,Date,Buyer,Phone,Method,Copies,Total,Staff,Void,Void reason`.
- One row per sale, as UTF-8 bytes.

### 4.6 `@Transactional(readOnly = true) public List<CashRow> cashSummary(LocalDate from, LocalDate to)`
- **Validation:** `from` and `to` required (validation errors); `to` not before `from`; at most 92 days apart (inclusive). Otherwise
  `ShopSupport.validation("to", "Use a range of at most 92 days.")`.
- **Query:**
  ```sql
  select s.sold_on, s.created_by, (select ap.full_name from admin_profiles ap where ap.user_id = s.created_by) as staff_name,
    s.payment_method, count(*) as count, coalesce(sum(s.total), 0) as amount
  from shop_offline_sales s
  where s.voided_at is null and s.sold_on between ? and ?
  group by s.sold_on, s.created_by, s.payment_method
  order by s.sold_on desc, staff_name, s.payment_method
  ```

### 4.7 `@Transactional(readOnly = true) public OfflinePrice price(UUID bookId, UUID setId)`
- Exactly one id, else `ShopSupport.validation("bookId", "Pick a book or a set.")`.
- **Book** (not deleted, else `notFound`):
  - `listPrice` from `ShopPricing` as in 4.1;
  - `stockQty` = `stock_qty`;
  - `counted = stockQty != null`.
- **Set** (not deleted):
  - `listPrice = price`;
  - `stockQty` = the smallest `stock_qty` among the set's non-deleted books whose `stock_qty` is not null (null when none);
  - `counted = stockQty != null`.

### 4.8 `@Transactional(readOnly = true) public List<StaffName> staff()`
```sql
select u.id, coalesce(ap.full_name, u.email) as name from users u left join admin_profiles ap on ap.user_id = u.id
where u.role in ('MASTER_ADMIN', 'SYSTEM_ADMIN') and u.status = 'ACTIVE' and u.deleted_at is null order by name
```
If the `users` table has no `email` column, use `'Staff'` instead and note it in your report.

### 4.9 `public byte[] receipt(UUID id)`
- `OfflineSale sale = detail(id);`
- map its lines to `ShopOrderLine(bookId, setId, title, null, unitPrice, listPrice, qty, lineTotal)` (see
  `shop/orders/ShopOrderLine.java`);
- call `receipts.render(sale.saleCode(), sale.soldOn(), sale.buyerName(), sale.buyerPhone(), sale.paymentMethod(), lines, sale.listTotal(), sale.total(), sale.voidedAt() != null)`.

## Step 5: `ShopOfflineReceiptPdf` (in `shop/orders/`, `public` class, `@Component`)
Copy the structure of `ShopReceiptPdf.render` (font, logo, A4 page, `ShopPdfPen.header`, `ShopPdfPen.items(pen, lines, top, 15)`,
totals, footer).
- **Method:** `public byte[] render(String saleCode, LocalDate soldOn, String buyerName, String buyerPhone, String method, List<ShopOrderLine> lines, BigDecimal listTotal, BigDecimal total, boolean voided)`.
- **Header:** title `"SALE RECEIPT"`, reference `saleCode`, date `soldOn.format(DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH))`.
- **Buyer block:**
  - only when `buyerName` or `buyerPhone` is set: the label `"SOLD TO"`, then the name, then `"Phone: " + phone`;
  - always print `"Paid by: " + label`, where label is `Cash`, `bKash`, `Nagad`, `Card` or `Other`.
- **Totals:**
  - `"List price"` (listTotal), only when it differs from total;
  - `"Discount"` (listTotal − total), only when above zero;
  - `"Total paid"` (total) in green, as `ShopReceiptPdf` does for "Paid so far".
- **Void:** when `voided`, print `"VOID"` large in red under the header (copy how colours are used in that file).
- **Footer:** copy `ShopReceiptPdf.footer`.
- Every text goes through `ShopPdfPen.text(...)` / `ShopPdfPen.money(...)`, as the existing receipt does.

## Step 6: `OfflineSaleController` (`@RestController`, package `shop.offline`)
Copy the parameter style of `ShopStaffOrdersController` (`@DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate`).

| Mapping | Calls |
|---|---|
| `@PostMapping("/api/v1/staff/shop/offline-sales")` `create(@RequestBody OfflineSaleInput)` | `service.create` |
| `@GetMapping("/api/v1/staff/shop/offline-sales")` `list(from, to, method, staff, q, status, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "50") int size)` | `service.list` |
| `@GetMapping("/api/v1/staff/shop/offline-sales.csv")` same filters | `ResponseEntity<byte[]>`, `text/csv; charset=UTF-8`, `attachment; filename="offline-sales.csv"` |
| `@GetMapping("/api/v1/staff/shop/offline-sales/cash-summary")` `from`, `to` | `service.cashSummary` |
| `@GetMapping("/api/v1/staff/shop/offline-sales/price")` `bookId`, `setId` (both optional `UUID`) | `service.price` |
| `@GetMapping("/api/v1/staff/shop/offline-sales/staff")` | `service.staff` |
| `@GetMapping("/api/v1/staff/shop/offline-sales/{id}")` | `service.detail` |
| `@PostMapping("/api/v1/staff/shop/offline-sales/{id}/void")` `@RequestBody OfflineVoidInput` | `service.voidSale` |
| `@GetMapping("/api/v1/staff/shop/offline-sales/{id}/receipt.pdf")` | `application/pdf`, `inline; filename="receipt-{saleCode or id}.pdf"`, as the `pdf(...)` helper in `ShopStaffOrdersController` |

`{id}` is a `UUID` path variable, so `/cash-summary`, `/price` and `/staff` never clash with it (Spring prefers literal paths). Still
declare the literal mappings **above** `{id}` in the file, for readers.

The shop switch filter (`ShopSwitchFilter`) already blocks `/api/v1/staff/shop/**` when the shop is off. Check this by reading the
filter; if it does not cover your paths, say so in your report and change nothing.

## Step 7: Checks
1. `cd api && ./mvnw -q -o compile`: no output.
2. `grep -n "OFFLINE_SALE_VOID" -r api/src/main`: nothing.
3. Read your SQL once more against PLAN.md section 3.1.

## Step 8: Finish
1. Commit: `Bookstore: offline book sales API (V123, stock moves, receipt, CSV, cash summary)` with the trailer line.
2. Write `docs/staff-library/reports/B.md`: every file, every place you left the brief, the check outputs, open questions. Commit it.
3. Final message: commit hashes and the files changed.
