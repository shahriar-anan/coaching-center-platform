# Agent C: Master Admin notifications (stage M5)

**Worktree:** `F:\cc-wt\sl-c` · **Branch:** `feat/sl-c` · **Wave:** W2 (in parallel with D, E, F; they never touch your files).
Your branch starts from `feat/client-ui-dec` **after** agents A (permissions) and B (offline sales API, package `shop/offline`) were
merged, so `OfflineSaleService` already exists.

## Goal
Add 10 notification kinds and one new tab ("Activity"):
- tasks for both admins: **refund due** and **review waiting**;
- alerts for the Master Admin when **other staff** record a refund, void an offline sale, change prices, save a discount, or change
  store settings, couriers or COD blocks;
- a **daily summary** to the Master Admin at 09:00 Dhaka.

The full table is in PLAN.md section 4.1. Payload keys there are exact.

## Rules (from PLAN.md section 6; read it too)
- Edit **only** these files:
  - `api/.../staffnotifications/StaffNotificationKind.java`, `StaffNotificationGroup.java`, `StaffTasks.java`, new `StaffDailySummaryJob.java`;
  - `api/.../shop/ShopNotices.java`, `api/.../shop/ShopSettingsController.java`;
  - `api/.../shop/orders/ShopOrderTx.java`, `ShopStaffOrderTx.java`, `ShopCouriers.java`, `ShopCodBlocks.java`;
  - `api/.../shop/engage/ShopReviewService.java`, `ShopReviewModerationService.java`;
  - `api/.../shop/catalog/ShopBookService.java`, `ShopSetService.java`, `ShopBookBulkService.java`, `ShopDiscountService.java`;
  - `api/.../shop/offline/OfflineSaleService.java` (one call in `voidSale` only);
  - web: `web/src/lib/api/exam/staff-notifications.ts`, `web/src/components/staff/notifications/notification-text.ts`,
    `notifications-page.tsx`, `web/src/i18n/messages/en/staffNotifications.ts`, `bn/staffNotifications.ts`.

  (`api/...` = `api/src/main/java/com/coachingcenter/api`.)
- No tests, no servers, no database. Never read or print `api/.env`.
- Checks: `cd api && ./mvnw -q -o compile`; `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`; `npx eslint <files>`.
- Commit on `feat/sl-c` only, ending with `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`. Never push, merge or reset.
- Stuck twice on the same error: stop and write it in your report.
- **Payload trap:** `StaffNotificationWriter.checkPayload` refuses:
  - keys containing `account`, `bank`, `routing`, `wallet`, `iban`, `card` or `password`;
  - text with 9 or more digits in a row;
  - text longer than 300 characters.
  Use only the keys below. Pass every title, name and reason through `StaffNotificationWriter.fitText(...)`. Never add a phone number.
- Every notify call must not break the action that triggered it. The writer joins the caller's transaction; that is fine (the
  existing `newOrder` works this way).

## Read first
- `staffnotifications/StaffNotificationWriter.java` (`notify`, `complete`, `fitText`).
- `staffnotifications/StaffNotificationGroup.java`, `StaffTasks.java`, `StaffNotificationKind.java`.
- `shop/ShopNotices.java` (`newOrder`, `lowStock`, `done`): copy this style.
- `exams/NoticeCleanupJob.java` (the scheduled-job pattern and the `app.exam-jobs.scheduled` guard).
- `finance/FinanceService.java`: `summary(...)` (line ~255) and how it reads `sources` (line ~406 onward).

## Part 1: kinds, area, task keys

### 1.1 `StaffNotificationKind`
Append these 10 constants **after** `BOOK_STOCK_LOW`, each with a JavaDoc line in the same style as the others:

| Constant | JavaDoc |
|---|---|
| `BOOK_REFUND_DUE` | To the Master Admin and System Admins: a paid book order was cancelled, returned or paid after closing, so money must be refunded by hand. Payload: orderNo, amount. |
| `BOOK_REVIEW_WAITING` | To the Master Admin and System Admins: a book review waits for approval. Payload: bookTitle, rating. |
| `ACTIVITY_BOOK_REFUND` | To every other Master Admin: a staff member recorded a book refund. Payload: personName, orderNo, amount. |
| `ACTIVITY_OFFLINE_SALE_VOIDED` | To every other Master Admin: a staff member voided an offline book sale. Payload: personName, saleCode, amount, reason. |
| `ACTIVITY_BOOK_PRICE` | To every other Master Admin: a staff member changed the prices of a published book. Payload: personName, title, previousListPrice, listPrice, previousSalePrice, salePrice, previousStudentPrice, studentPrice. |
| `ACTIVITY_SET_PRICE` | To every other Master Admin: a staff member changed the price of a published set. Payload: personName, title, previousPrice, price. |
| `ACTIVITY_BULK_PRICE` | To every other Master Admin: a staff member put books on sale or ended a sale in bulk. Payload: personName, count, percent (null when the sale was ended). |
| `ACTIVITY_DISCOUNT` | To every other Master Admin: a staff member created or changed a discount. Payload: personName, title, change (CREATED or UPDATED). |
| `ACTIVITY_SHOP_SETTINGS` | To every other Master Admin: a staff member changed the store settings, the couriers or a COD block. Payload: personName, what (SETTINGS, COURIER or COD_BLOCK). |
| `ACTIVITY_DAILY_SUMMARY` | To every Master Admin, at 09:00 Dhaka: yesterday's money and library figures. Payload: date, income, examSales, courseSales, bookSales, offlineBookSales, offlineSaleCount, refunds, booksPublished, restockWaiting. |

The longest name is 28 characters; the column holds 40.

### 1.2 `StaffNotificationGroup`
- The enum becomes `INSTALLMENT, PAY, OFFLINE, COURSES, BOOKSTORE, ACTIVITY, OTHER;`.
- In `of(String kind)`, add as the **first** check:
  ```java
  		if (kind.startsWith("ACTIVITY_")) {
  			return ACTIVITY;
  		}
  ```

### 1.3 `StaffTasks`
Add, in the same style:
```java
	public static String bookRefund(UUID orderId) {
		return "book-refund:" + orderId;
	}

	public static String bookReview(UUID reviewId) {
		return "book-review:" + reviewId;
	}
```

## Part 2: `ShopNotices` methods
Add a second recipients query and these methods. Every method is `@Transactional` and documented with one JavaDoc line.

```java
	private static final String MASTER_SQL = "select id from users where role = 'MASTER_ADMIN' "
			+ "and status = 'ACTIVE' and deleted_at is null order by id";
```

**A. `public void refundDue(UUID orderId)`**
- read `select order_code, paid from shop_orders where id = ?`; if no row, return;
- payload: `orderNo` = order_code, `amount` = paid;
- for each admin in `STAFF_SQL`:
  `staff.notify(admin, StaffNotificationKind.BOOK_REFUND_DUE, payload, "/staff/bookstore/orders/" + orderId, "BOOK_REFUND_DUE:" + admin + ":" + orderId, StaffTasks.bookRefund(orderId));`

**B. `public void reviewWaiting(UUID reviewId)`**
- read
  `select r.rating, b.title from shop_reviews r join shop_books b on b.id = r.book_id where r.id = ? and r.status = 'PENDING'`; if
  no row, return;
- if `select count(*) from staff_notifications where task_key = ? and done_at is null` (with `StaffTasks.bookReview(reviewId)`) is
  above 0, return (the task is already open);
- payload: `bookTitle` = `StaffNotificationWriter.fitText(title)`, `rating` = rating;
- dedupe key: `"BOOK_REVIEW_WAITING:" + admin + ":" + reviewId + ":" + clock.instant().toEpochMilli()`;
- link: `"/staff/bookstore/reviews"`;
- task: `StaffTasks.bookReview(reviewId)`;
- recipients: `STAFF_SQL`.

**C. A private helper for every activity alert**
```java
	/** Tells every Master Admin except the one who acted. */
	private void activity(StaffNotificationKind kind, Map<String, Object> payload, String link, UUID actorId) {
		for (UUID master : jdbc.queryForList(MASTER_SQL, UUID.class)) {
			if (master.equals(actorId)) {
				continue;
			}
			staff.notify(master, kind, payload, link, kind.name() + ":" + master + ":" + UUID.randomUUID());
		}
	}

	/** The staff member's name for a notice, or "Staff" when there is none. */
	private String personName(UUID actorId) {
		List<String> names = jdbc.queryForList("select full_name from admin_profiles where user_id = ?", String.class, actorId);
		return names.isEmpty() || names.get(0) == null ? "Staff" : StaffNotificationWriter.fitText(names.get(0));
	}
```
Each payload below is a `LinkedHashMap<String, Object>` whose first entry is `personName` = `personName(actorId)`.

**D. Public activity methods** (each builds its payload, then calls `activity(...)`):

| Method | Payload after personName | Link |
|---|---|---|
| `refundRecorded(UUID orderId, BigDecimal amount, UUID actorId)` | `orderNo` (from `select order_code from shop_orders where id = ?`), `amount` | `/staff/bookstore/orders/{orderId}` |
| `offlineSaleVoided(UUID saleId, UUID actorId)` | read `select sale_code, total, void_reason from shop_offline_sales where id = ?`: `saleCode`, `amount` = total, `reason` = fitText(void_reason) | `/staff/bookstore/offline-sales/{saleId}` |
| `bookPrice(UUID bookId, String title, BigDecimal previousListPrice, BigDecimal listPrice, BigDecimal previousSalePrice, BigDecimal salePrice, BigDecimal previousStudentPrice, BigDecimal studentPrice, UUID actorId)` | `title` = fitText(title), then the six prices in that order (null allowed) | `/staff/bookstore/books/{bookId}` |
| `setPrice(UUID setId, String title, BigDecimal previousPrice, BigDecimal price, UUID actorId)` | `title` = fitText(title), `previousPrice`, `price` | `/staff/bookstore/sets/{setId}` |
| `bulkPrice(int count, Integer percent, UUID actorId)` | `count`, `percent` (null for an ended sale) | `/staff/bookstore/books` |
| `discount(String title, String change, UUID actorId)` | `title` = fitText(title), `change` | `/staff/bookstore/discounts` |
| `shopSettings(String what, UUID actorId)` | `what` | `/staff/bookstore/settings` |

Add `import java.math.BigDecimal;` and whatever else the compiler asks for.

## Part 3: call sites
Find each method by name. "Actor" is `ShopSupport.actorId()` unless a local `actor` / `actorId` variable already exists; use that one.
Where a class has no `ShopNotices` yet, add it to the constructor (a field `private final ShopNotices notices;`, set in the constructor
like the other fields). Spring wires it.

1. **`shop/orders/ShopOrderTx.java`, method `event(UUID orderId, String kind, String status, String note, UUID actorId, Instant now)`**
   - after the insert, add:
     ```java
     		if ("REFUND_DUE".equals(kind)) {
     			notices.refundDue(orderId);
     		}
     ```
   - This covers all three places that write a refund-due event today.
2. **`shop/orders/ShopStaffOrderTx.java`, method `returned(...)`**
   - after `orders.event(id, ShopOrderRules.RETURN, RETURNED, reason, actor, now);` add:
     ```java
     		if (facts.paid().signum() > 0) {
     			orders.event(id, "REFUND_DUE", null, "Returned after payment: refund by hand on the SSLCommerz panel.", actor, now);
     		}
     ```
3. **`shop/orders/ShopStaffOrderTx.java`, method `refund(...)`**
   - after its final `orders.event(...)` line add:
     ```java
     		notices.done(StaffTasks.bookRefund(id));
     		notices.refundRecorded(id, amount, actor);
     ```
   - The class already has a `notices` field.
4. **`shop/engage/ShopReviewService.java`**, the method that writes a review (it contains
   `"PUBLISH_AT_ONCE".equals(values.reviewsModeration())` and `jdbc.update(UPSERT, …)`):
   - add `ShopNotices` to the constructor;
   - after the `jdbc.update(UPSERT, …)` line add:
     ```java
     		if ("PENDING".equals(status)) {
     			UUID reviewId = jdbc.queryForObject("select id from shop_reviews where book_id = ? and user_id = ?", UUID.class, bookId, me);
     			notices.reviewWaiting(reviewId);
     		}
     ```
   - Use the method's real variable names for the book id and the user id. Read the method first.
5. **`shop/engage/ShopReviewModerationService.java`**: add `ShopNotices` to the constructor. In `approve`, `hide` and `delete`, after the
   change is written, add `notices.done(StaffTasks.bookReview(reviewId));`.
6. **`shop/catalog/ShopBookService.java`, method `update`**
   - add `ShopNotices` to the constructor if it is not there;
   - right after `Clean clean = clean(input);` add `boolean priceAlert = published && pricesChanged(old, clean);`;
   - just before `return queries.book(id);` add:
     ```java
     		if (priceAlert) {
     			notices.bookPrice(id, old.title(), old.listPrice(), clean.listPrice(), old.salePrice(), clean.salePrice(),
     					old.studentPrice(), clean.studentPrice(), actor);
     		}
     ```
   - Do not change the permission checks.
7. **`shop/catalog/ShopSetService.java`, method `update`**
   - there is a check `"PUBLISHED".equals(old.status()) && old.price().compareTo(clean.price()) != 0`; store it in
     `boolean priceAlert` before the update;
   - after the update succeeds, before the return, call `notices.setPrice(id, <the set's English title from old>, old.price(), clean.price(), ShopSupport.actorId())`;
   - read the record to find the title field name.
8. **`shop/catalog/ShopBookBulkService.java`**
   - in `case "SALE_PERCENT"`, after the loop: `if (changed > 0) { notices.bulkPrice(changed, percent, ShopSupport.actorId()); }`;
   - in `case "CLEAR_SALE"`, after the loop: `if (changed > 0) { notices.bulkPrice(changed, null, ShopSupport.actorId()); }`;
   - `changed` starts at 0 before the `switch` and only one case runs, so inside the case it is that case's count.
9. **`shop/catalog/ShopDiscountService.java`**: at the end of `create`, `notices.discount(<title>, "CREATED", ShopSupport.actorId())`;
   at the end of `update`, `"UPDATED"`. Use the cleaned title the method saved. Nothing in `delete`.
10. **`shop/ShopSettingsController.java`, method `put`**: inject `ShopNotices`; after the save, before returning,
    `notices.shopSettings("SETTINGS", ShopSupport.actorId());`. Keep the return value the same (store it in a local first).
11. **`shop/orders/ShopCouriers.java`**: at the end of `create` and `update`, `notices.shopSettings("COURIER", ShopSupport.actorId());`.
    Nothing in `delete`.
12. **`shop/orders/ShopCodBlocks.java`**: at the end of `create`, `notices.shopSettings("COD_BLOCK", ShopSupport.actorId());`.
    Nothing in `delete`.
13. **`shop/offline/OfflineSaleService.java`, method `voidSale`**: inject `ShopNotices`; after the
    `audit.record("SHOP_OFFLINE_SALE_VOIDED", …)` line, add `notices.offlineSaleVoided(id, actor);`.

**Circular dependency check:** `ShopNotices` depends only on `JdbcTemplate`, `StaffNotificationWriter` and `Clock`. Do not give it any
other dependency.

## Part 4: `StaffDailySummaryJob` (new, package `staffnotifications`)

```java
/** Every morning at 09:00 Dhaka: yesterday's money and library figures for each Master Admin (docs/staff-library/PLAN.md 4.3). */
@Component
public class StaffDailySummaryJob {
	// fields: JdbcTemplate jdbc, StaffNotificationWriter writer, FinanceService finance, Clock clock
	// @Value("${app.exam-jobs.scheduled:true}") private boolean scheduled = true;

	@Scheduled(cron = "0 0 9 * * *", zone = "Asia/Dhaka")
	public void daily() {
		if (scheduled) {
			run(LocalDate.now(clock.withZone(ZoneId.of("Asia/Dhaka"))).minusDays(1));
		}
	}

	/** Sends the summary of one day; returns how many notifications were written. */
	@Transactional
	public int run(LocalDate day) { ... }
}
```
`run(day)` works as follows:
1. **Money.** Call `finance.summary(day.toString(), day.toString(), null, null)`.
   - Read how `summary` treats a null `sources`. If null is not "all sources", pass instead the joined `FinanceService.ALL` (with `,`
     or whatever separator its parser uses).
   - If offline sources are refused while the offline switch is off, leave them out the same way the controller does. Write what you
     found in your report.
2. From `summary.sources()` (a list of `SourceTotal(source, direction, total, count)`), make a small lookup by source name. Read each
   value **by string**; a missing source is 0:
   - `examSales` = `ONLINE_ORDERS` total;
   - `courseSales` = `COURSE_PAYMENTS` total;
   - `bookSales` = `BOOK_SALES` total;
   - `offlineBookSales` = `"OFFLINE_BOOK_SALES"` total, and `offlineSaleCount` = its `count` (another agent adds this source in
     parallel; until then it is simply missing);
   - `refunds` = `COURSE_REFUNDS` + `BOOK_REFUNDS` totals;
   - `income` = `summary.income()`.
3. **`booksPublished`:**
   `select count(*) from audit_log where action in ('SHOP_BOOK_PUBLISHED', 'SHOP_SET_PUBLISHED') and created_at >= ? and created_at < ?`,
   using the Dhaka start of `day` and of `day + 1` as `Timestamp`s.
4. **`restockWaiting`:** read `shop/orders/ShopOverviews.java` method `waiting(...)` to find the back-in-stock request table, then count
   its open requests with a plain `count(*)` using the same "open" condition.
5. **Skip** when `income`, `refunds` and `booksPublished` are all zero: return 0.
6. **Payload** (`LinkedHashMap`, keys exactly): `date` = `day.toString()`, `income`, `examSales`, `courseSales`, `bookSales`,
   `offlineBookSales`, `offlineSaleCount`, `refunds`, `booksPublished`, `restockWaiting`. **Never add a per-method split.**
7. **Send:** for each Master Admin (`select id from users where role = 'MASTER_ADMIN' and status = 'ACTIVE' and deleted_at is null order by id`):
   `writer.notify(master, StaffNotificationKind.ACTIVITY_DAILY_SUMMARY, payload, "/staff/finance", "ACTIVITY_DAILY_SUMMARY:" + master + ":" + day)`.
   Count the `true` results and return the count.

## Part 5: Web

### 5.1 `web/src/lib/api/exam/staff-notifications.ts`
`StaffNotificationGroup` becomes `"INSTALLMENT" | "PAY" | "OFFLINE" | "COURSES" | "BOOKSTORE" | "ACTIVITY" | "OTHER"`.

### 5.2 `web/src/components/staff/notifications/notifications-page.tsx`
`const AREAS = ["INSTALLMENT", "PAY", "OFFLINE", "COURSES", "BOOKSTORE", "ACTIVITY"] as const;`. Nothing else.

### 5.3 `web/src/components/staff/notifications/notification-text.ts`
1. Add the 10 kind names to `KNOWN_KINDS`.
2. Add a helper below `money(...)`:
   ```ts
   /** "৳500 → ৳450" style pairs for each price that changed, joined with "; ". Empty when nothing changed. */
   function priceChanges(payload: StaffNotificationPayload, t: Translate, locale: Locale): string {
     const pairs: Array<[string, unknown, unknown]> = [
       ["staffNotifications.priceList", payload.previousListPrice, payload.listPrice],
       ["staffNotifications.priceSale", payload.previousSalePrice, payload.salePrice],
       ["staffNotifications.priceStudent", payload.previousStudentPrice, payload.studentPrice],
     ];
     return pairs
       .filter(([, before, after]) => changed(before, after))
       .map(([key, before, after]) =>
         t(key, {
           from: money(before, locale) || t("staffNotifications.priceNone"),
           to: money(after, locale) || t("staffNotifications.priceNone"),
         }),
       )
       .join("; ");
   }

   /** Whether a price changed: 500 and "500.00" are the same; a missing price differs from any number. */
   function changed(before: unknown, after: unknown): boolean {
     const empty = (value: unknown) => value === null || value === undefined || value === "";
     if (empty(before) || empty(after)) {
       return empty(before) !== empty(after);
     }
     return Number(before) !== Number(after);
   }
   ```
3. Add these cases in the `switch` next to the `BOOK_*` cases:
   ```ts
    case "BOOK_REFUND_DUE":
      return t("staffNotifications.kind.BOOK_REFUND_DUE", { orderNo: text(payload.orderNo), amount: money(payload.amount, locale) });
    case "BOOK_REVIEW_WAITING":
      return t("staffNotifications.kind.BOOK_REVIEW_WAITING", { bookTitle: text(payload.bookTitle), rating: formatNumber(count(payload.rating), locale) });
    case "ACTIVITY_BOOK_REFUND":
      return t("staffNotifications.kind.ACTIVITY_BOOK_REFUND", { person: personLabel(payload, t), orderNo: text(payload.orderNo), amount: money(payload.amount, locale) });
    case "ACTIVITY_OFFLINE_SALE_VOIDED":
      return t("staffNotifications.kind.ACTIVITY_OFFLINE_SALE_VOIDED", { person: personLabel(payload, t), saleCode: text(payload.saleCode), amount: money(payload.amount, locale), reason: text(payload.reason) });
    case "ACTIVITY_BOOK_PRICE":
      return t("staffNotifications.kind.ACTIVITY_BOOK_PRICE", { person: personLabel(payload, t), title: text(payload.title), changes: priceChanges(payload, t, locale) });
    case "ACTIVITY_SET_PRICE":
      return t("staffNotifications.kind.ACTIVITY_SET_PRICE", { person: personLabel(payload, t), title: text(payload.title), from: money(payload.previousPrice, locale), to: money(payload.price, locale) });
    case "ACTIVITY_BULK_PRICE":
      return payload.percent === null || payload.percent === undefined
        ? t("staffNotifications.kind.ACTIVITY_BULK_PRICE_CLEAR", { person: personLabel(payload, t), count: formatNumber(count(payload.count), locale) })
        : t("staffNotifications.kind.ACTIVITY_BULK_PRICE", { person: personLabel(payload, t), count: formatNumber(count(payload.count), locale), percent: formatNumber(count(payload.percent), locale) });
    case "ACTIVITY_DISCOUNT":
      return t(text(payload.change).toUpperCase() === "CREATED" ? "staffNotifications.kind.ACTIVITY_DISCOUNT_CREATED" : "staffNotifications.kind.ACTIVITY_DISCOUNT_UPDATED", { person: personLabel(payload, t), title: text(payload.title) });
    case "ACTIVITY_SHOP_SETTINGS": {
      const what = text(payload.what).toUpperCase();
      const key = what === "COURIER" || what === "COD_BLOCK" ? what : "SETTINGS";
      return t(`staffNotifications.kind.ACTIVITY_SHOP_SETTINGS_${key}`, { person: personLabel(payload, t) });
    }
    case "ACTIVITY_DAILY_SUMMARY":
      return t("staffNotifications.kind.ACTIVITY_DAILY_SUMMARY", {
        date: text(payload.date) ? formatDate(text(payload.date), locale) : "",
        income: money(payload.income, locale),
        examSales: money(payload.examSales, locale),
        courseSales: money(payload.courseSales, locale),
        bookSales: money(payload.bookSales, locale),
        offlineBookSales: money(payload.offlineBookSales, locale),
        offlineSaleCount: formatNumber(count(payload.offlineSaleCount), locale),
        refunds: money(payload.refunds, locale),
        booksPublished: formatNumber(count(payload.booksPublished), locale),
        restockWaiting: formatNumber(count(payload.restockWaiting), locale),
      });
   ```
   `formatDate(value, locale)` returns a string (see `web/src/lib/format/index.ts` line ~136; this file already calls it the same
   way at line ~110).

### 5.4 i18n: `web/src/i18n/messages/en/staffNotifications.ts` and `bn/staffNotifications.ts`
Use these texts **exactly**:
- add `ACTIVITY` inside `tabs`;
- add the `kind.*` entries inside the existing `kind` object;
- add `priceList`, `priceSale`, `priceStudent`, `priceNone` at the top level of the namespace (next to `sheetsOne` / `sheetsMany`, wherever those live).

| Key | en | bn |
|---|---|---|
| `tabs.ACTIVITY` | Activity | কার্যক্রম |
| `kind.BOOK_REFUND_DUE` | Refund due on book order {orderNo}: {amount} was paid. Refund it on the SSLCommerz panel, then record it here. | বইয়ের অর্ডার {orderNo}-এর টাকা ফেরত দিতে হবে: {amount} পরিশোধ করা হয়েছিল। SSLCommerz প্যানেল থেকে ফেরত দিয়ে এখানে রেকর্ড করুন। |
| `kind.BOOK_REVIEW_WAITING` | A {rating}-star review of {bookTitle} is waiting for approval. | {bookTitle} বইয়ের একটি {rating} তারকা রিভিউ অনুমোদনের অপেক্ষায় আছে। |
| `kind.ACTIVITY_BOOK_REFUND` | {person} recorded a refund of {amount} on book order {orderNo}. | {person} বইয়ের অর্ডার {orderNo}-এ {amount} ফেরত দেওয়ার রেকর্ড করেছেন। |
| `kind.ACTIVITY_OFFLINE_SALE_VOIDED` | {person} voided offline sale {saleCode} ({amount}): {reason} | {person} অফলাইন বিক্রি {saleCode} ({amount}) বাতিল করেছেন: {reason} |
| `kind.ACTIVITY_BOOK_PRICE` | {person} changed the price of {title}: {changes}. | {person} {title} বইয়ের দাম বদলেছেন: {changes}। |
| `kind.ACTIVITY_SET_PRICE` | {person} changed the price of the set {title}: {from} → {to}. | {person} {title} সেটের দাম বদলেছেন: {from} → {to}। |
| `kind.ACTIVITY_BULK_PRICE` | {person} put {count} books on a {percent}% sale. | {person} {count}টি বইয়ে {percent}% ছাড় দিয়েছেন। |
| `kind.ACTIVITY_BULK_PRICE_CLEAR` | {person} ended the sale on {count} books. | {person} {count}টি বইয়ের ছাড় তুলে দিয়েছেন। |
| `kind.ACTIVITY_DISCOUNT_CREATED` | {person} created the discount {title}. | {person} "{title}" ছাড়টি তৈরি করেছেন। |
| `kind.ACTIVITY_DISCOUNT_UPDATED` | {person} changed the discount {title}. | {person} "{title}" ছাড়টি বদলেছেন। |
| `kind.ACTIVITY_SHOP_SETTINGS_SETTINGS` | {person} changed the store settings. | {person} স্টোর সেটিংস বদলেছেন। |
| `kind.ACTIVITY_SHOP_SETTINGS_COURIER` | {person} changed the couriers. | {person} কুরিয়ারের তালিকা বদলেছেন। |
| `kind.ACTIVITY_SHOP_SETTINGS_COD_BLOCK` | {person} stopped cash on delivery for a buyer. | {person} একজন ক্রেতার ক্যাশ অন ডেলিভারি বন্ধ করেছেন। |
| `kind.ACTIVITY_DAILY_SUMMARY` | Yesterday ({date}): {income} came in. Exams {examSales}, courses {courseSales}, books online {bookSales}, books offline {offlineBookSales} ({offlineSaleCount} sales). Refunds {refunds}. {booksPublished} books published; {restockWaiting} back-in-stock requests waiting. | গতকাল ({date}) মোট আয় {income}। পরীক্ষা {examSales}, কোর্স {courseSales}, অনলাইনে বই {bookSales}, অফলাইনে বই {offlineBookSales} ({offlineSaleCount}টি বিক্রি)। ফেরত {refunds}। {booksPublished}টি বই প্রকাশিত হয়েছে; স্টকে ফেরার {restockWaiting}টি অনুরোধ অপেক্ষায়। |
| `priceList` | list {from} → {to} | মূল দাম {from} → {to} |
| `priceSale` | sale {from} → {to} | ছাড়ের দাম {from} → {to} |
| `priceStudent` | student {from} → {to} | শিক্ষার্থীর দাম {from} → {to} |
| `priceNone` | none | নেই |

If the files place `tabs` or `kind` differently, follow the file. The same key paths must exist in both languages. If the file already
uses a different word for a term (for example "রিভিউ" vs "পর্যালোচনা"), use the file's word and say so in your report.

## Part 6: checks and finish
1. `cd api && ./mvnw -q -o compile`: no output.
2. `grep -rn "notices\.\(refundDue\|reviewWaiting\|refundRecorded\|offlineSaleVoided\|bookPrice\|setPrice\|bulkPrice\|discount\|shopSettings\)" api/src/main/java`:
   each call site from Part 3 appears once.
3. `cd web && npx tsc --noEmit -p . 2>&1 | grep -v "__tests__\|\.test\.ts"`: clean. Then `npx eslint` on your four web files.
4. Commit (one or two commits): `Notifications: refund due, review waiting, Master Admin activity alerts, daily summary`, with the
   trailer line.
5. Write `docs/staff-library/reports/C.md`:
   - every file;
   - what you found about `FinanceService.summary` sources;
   - the restock table and condition you used;
   - test files that will break because of new constructor arguments (search `new ShopReviewService(`, `new ShopNotices(` etc. under
     `api/src/test`; list them, do not edit them);
   - open questions.
   Commit it.
6. Final message: commit hashes and files.
