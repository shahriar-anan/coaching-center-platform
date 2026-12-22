# Brief A2: online orders API (return/refund, reverse payment, delete)

Worktree `F:\cc-wt\cr-a2`, branch `cr/a2-orders`. Features: PLAN F9 (online), F10 (online). Contracts: CONTRACTS 1, 2, 3.6.
Owned files: README section 4, row A2 (`api/.../shop/orders/**` except `ShopOfflineReceiptPdf.java`, `ShopOrderPdfs.java`, `ShopPdfPen.java`).

## Read first

- `ShopStaffOrderTx.java` (whole: `act`, `refund`, `returned`, `blockAfterReturns`, `facts`), `ShopOrderRules.java`, `ShopStaffOrders.java`,
  `ShopStaffOrdersController.java`, `ShopStaffOrder.java`, `ShopOrderViews.java` (how the staff order is built), `ShopOrderTx.java`
  (`giveStock`, `event`, `setStatus`)
- The SSLCommerz callback code for book orders (Grep `tran_id` and `IPN` under `shop/orders`), to check the deleted-order path
- `api/.../shop/ShopReturns.java`, `ShopDeletes.java`, `ShopStock.java`, `ShopNotices.java`, `staffnotifications/StaffTasks.java`
- `V118__shop.sql` (orders, items, events, payments), `V124__client_round.sql`

## Steps (commit after each)

1. **View.** Append `returns`, `returnable`, `paidOnline` to `ShopStaffOrder` (add the `Returnable` record in this package). Build them in the
   staff order reader: `returnable` from the order items (`unitPrice` = line_total / qty) and `ShopReturns.returnedByOrderLine`, **only when
   the status is SHIPPED or DELIVERED** (else an empty list); `paidOnline`
   = sum of PAID `shop_payments`. Fix every constructor call in your files. Compile.
2. **Rules.** In `ShopOrderRules`: constants `RETURN_REFUND`, `DELETE`, `REVERSE_PAYMENT`; extend `allowed(...)` with CONTRACTS 3.6 rules
   (you may add parameters: returned-all flag, refunded amount, has-paid-payment). Map their permissions where the existing kinds are
   mapped (RETURN_REFUND → SHOP_ORDERS, the other two → SHOP_DELETE). Keep all existing kinds and their rules unchanged. Compile.
3. **Return/refund.** `returnItems(orderId, ReturnInput, actor)` in `ShopStaffOrderTx` (transactional, order row locked like `act` does) and
   route `POST /api/v1/staff/shop/orders/{id}/returns`. Follow CONTRACTS 3.6 step by step. Lines are matched by `bookId`/`setId`; first check
   that the order has at most one item per book/set (the cart merges them); if not, refuse `returnNotAllowed` and note it in your report.
   Audit `SHOP_ORDER_RETURNED`. Return the staff order. Compile.
4. **Reverse payment.** `reversePayment(orderId, note, actor)` and its route. CONTRACTS 3.6. Compile.
5. **Delete.** `deletePreview(orderId)` and `delete(orderId, restock, actor)` and their routes. Order of work: lock, preview data, stock via
   `ShopDeletes.stockForDelete(..., offline=false, ...)`, snapshot = the staff order view taken before deleting, `notices.done` for the two
   staff tasks, `delete from shop_orders`, audit `SHOP_ORDER_DELETED`. Compile.
6. **Callback check.** Read the SSLCommerz IPN/success/fail handlers for book payments. With the payment row gone (cascade), confirm the
   handler treats it as unknown (no exception, no insert). Change it only if it would throw; describe what you found in the progress file.

## Tests to write (compile only)

`api/src/test/java/com/coachingcenter/api/shop/orders/ShopOrderClientRoundIT.java`, copying the setup of the nearest staff order IT:
- Delivered order, return all with COURIER_FAILED → RETURNED, COD block count not increased; with CUSTOMER_RETURNED → increased.
- Partial return (1 of 2) keeps the status; `returnable.returned` = 1; refund adds to `refund_amount` and writes a REFUND event.
- Refund above paid − refunded → `refundTooHigh`; PLACED order with nothing paid → `returnNotAllowed`.
- Cancelled paid order: lines refused (`returnNotAllowed`), refund-only accepted; `returnable` is empty.
- Written-off line: stock unchanged, history `RETURN +1` (linked) and `DAMAGED −1` (unlinked); a later delete with restock does not add it back.
- Reverse payment on a paid online order → payment REVERSED, `paid` down, Finance BOOK_SALES no longer counts it; nothing paid → `paymentNotPaid`.
- Delete with restock: stock back, items/events/payments gone, stock moves kept with `order_id` null, snapshot row; System Admin → 403.
- `nextActions` contains RETURN_REFUND for a delivered order and DELETE only for the Master Admin.

## Done when

All steps committed; `cr-mvn.ps1 -Agent A2 -Goal test-compile` passes; progress file current, including the callback finding.

## Pitfalls

- Do not remove or change the existing `RETURN` and `REFUND` actions: other tests use them.
- `due` and `paid` have a CHECK `>= 0`; clamp when reversing.
- Student notices about a deleted order keep their rows (the FK is SET NULL in V124); do not delete notices.
