# M1: orders and enrolment by payment (agent M)

## Built

- Package `com.coachingcenter.api.lms.money`:
  - `LmsOrderService` (public): `initiate` (POST rules of the preview store), `returned` (return), `ipn`, `get` (own order; re-asks SSLCommerz while INITIATED).
  - `LmsOrderTx`: `place` (advisory lock per student and course, the open order is CANCELLED, the new order is INITIATED with its amount and quoted parts fixed), `complete` (the paid step: locks the order row, validates like exam orders, makes the enrolment on the first order, adds the payment with a `CR-<year>-<n>` receipt, calls `LmsExamGrants` and `LmsNotices` after commit), `mark`.
  - `LmsOrderQuote`: the amount rules of plan section 7 and the refusal keys of the preview (`alreadyEnrolled`, `freeCourse`, `optionGone`, `notEnrolled`, `nothingDue`, `notOnSale`; a draft course is 404).
  - `LmsOrderRecheck`: the scheduled recheck of INITIATED course orders (mirror of `LiveExamPaymentRecheck`; 10 minutes, 24 hours, 5 attempts; does nothing with the switch off).
  - `LmsOrderController`: `POST /api/v1/lms/orders` (201), `GET /api/v1/lms/orders/{tranId}`, `GET|POST /api/v1/course-orders/{tranId}/return` (302 to `/courses/{courseId}/checkout/result?tran=`), `POST /api/v1/course-orders/{tranId}/ipn`. Student routes check the STUDENT role (staff 403).
  - `LmsPaymentController` / `LmsPaymentReader` / `LmsPaymentView`: `GET /api/v1/me/lms/payments` and the receipt PDF (`LmsReceiptPdf`, the offline fee receipt layout with its own code). Voided payments and refunds have no receipt (404).
  - `LmsAfterCommit`, `LmsOrderRequest`, `LmsOrderStarted`, `LmsOrderResult`.
- `exams/LiveExamPaymentGateway.Checkout` gains `callbackPath` and `productCategory`, with the 7-argument constructor kept for exam orders (`EXAM_CALLBACK_PATH`, `"exam"`). `exams/SslCommerzGateway` builds the callback and `product_category` from them. Exam URLs and categories are byte-for-byte unchanged (test covers it).
- Migration `V111__lms_money.sql` (M's reserved number): `lms_orders.parts` (JSONB, the quoted option parts), `lms_orders.discount_percent`, check on it, and `lms_receipt_seq`. Additive.

## Decisions

1. The parts and discount are fixed on the order at checkout (V111 columns), so the enrolment made by the payment has exactly the parts the student was quoted, even if the price or option changes or the day changes before the payment.
2. A first payment that finds the student already holding a live enrolment does not create a second one: the payment is attached to that enrolment (money is never refused).
3. A student who buys again after an enrolment has ended: the ended enrolment is revoked with reason "Replaced by a new purchase", then the new one is created (the partial unique index allows only one live enrolment). Flagged for M3 revoke/refund semantics.
4. A CANCELLED order can still be paid (its SSLCommerz session may still be open); as exam orders, the payment is recorded.
5. `LmsPaymentView.recordedBy` is null in M1 (no office payments yet); M3 adds the staff name.

## Tests

Run through `lms-mvn.ps1 -Agent M -Tests` (not -Full).

- `LmsOrderIT` 12/12: full price, discount, instalment first part and parts, later part, balance, refusals (already enrolled, not enrolled, nothing due, free, unknown option, draft 404, archived not on sale), second open order cancels the first, another student cannot read the order.
- `LmsOrderCallbackIT` 11/11: IPN then return, return then IPN, repeated IPN, result carries receipt and title, invalid payment FAILED, wrong amount FAILED, failed and cancelled lookups kept, a paid order not unpaid by a later answer, unreachable gateway (return leaves pending, IPN 503), payment on a cancelled order recorded, purchase after an ended enrolment.
- Existing order tests, unchanged and green: `SslCommerzGatewayTest` 16 (incl. 2 new), `LiveExamPaymentRecheckTest` 6, `DiscountOrderIT` 8, `BundleOrderIT` 9, `PackageDiscountOrderIT` 4, `PackageExamOrderIT` 1, `LiveExamPurchaseIT` 16, `PaymentHistoryIT` 7, `McqQuestionOrderIT` 3, `PublicAccessIT` 4, `ExamMailIT` 17, `LiveEvaluationIT` 64, `LiveGrantAdminIT` 13, `OrderFulfillmentIT` 1, `SslCommerzProfileGuardTest` 1.
- `AuditLogIT` (touched: route list): first run failed `openApiMatchesImplementedEndpoints` for the 7 new operations; added the `// LMS-M` block; rerun 3/3 green.
- Total of the first run: 196 tests, 1 failure (fixed as above).

## Outside ownership (questions for the orchestrator)

1. **Security and CORS for the callbacks are not done.** `auth/config/SecurityConfig.java` needs `permitAll()` for `GET|POST /api/v1/course-orders/*/return` and `POST /api/v1/course-orders/*/ipn` (next to the live-exam lines 56-59), and `common/web/WebCorsConfig.java` needs the two mappings next to the live-exam ones (lines 25-31). Without them the SSLCommerz callbacks get 401 once the switch is on. I did not edit them.
2. `SslCommerzGatewayTest.java` (exams test, not in my list): I added two tests, one for exam checkout unchanged and one for the course callbacks. Please accept with the merge.
3. `AuditLogIT.java`: the `// LMS-M` block (7 routes).

## Open questions

- No `LmsExamGrants` implementation yet (M2); the default does nothing, so course exam grants start in M2.
- Recheck covers INITIATED course orders only, as the exam recheck does.
