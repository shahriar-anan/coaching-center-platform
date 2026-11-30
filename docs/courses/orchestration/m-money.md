# Workstream M: money and access (phase 2)

Package `com.coachingcenter.api.lms.money`. Routes: contracts §3 "Money and access". Plan sections 6 and 7. Behaviour reference:
`completeOrder`, the order routes and the staff money routes of `web/src/lib/api/lms/preview/store.ts`. Real-money code: follow the
exam order code (`exams/LiveExamOrder*`, `SslCommerzGateway`, `LiveExamPaymentRecheck`) closely; do not change how exam orders behave.

## Slices

**M1. Orders and enrolment by payment.**
- `POST /lms/orders`: the rules of plan section 7 (one open order per student and course: a new one cancels the old; FULL at the
  effective price; INSTALMENT with an option at its resolved first part; INSTALMENT later at the next part; BALANCE at everything
  left; refusals as the preview). Amount fixed on the order.
- `SslCommerzGateway`: take the callback path from the caller (exam orders keep `/api/v1/live-exam-orders/...`; course orders use
  `/api/v1/course-orders/...`); `product_category` `course`. No other change to exam behaviour; their tests must stay green.
- Return and IPN: validate as exam orders do (val_id, amount, currency, status); idempotent; whichever comes first makes the
  enrolment (first order: parts from the option, resolved and fixed; access end from the rule) and the payment row (receipt number,
  `CR-` sequence); later orders add a payment. `LmsNotices.paymentReceived` (and `enrolled` for the first).
- `GET /lms/orders/{tranId}`: own orders; re-query SSLCommerz while `INITIATED`, as exam orders.
- `GET /me/lms/payments` and the receipt PDF (layout as the offline fee receipt).
- Tests: `LmsOrderIT` (full, instalment, later part, balance, refusals, second open order cancels the first), `LmsOrderCallbackIT`
  (IPN then return, return then IPN, repeated IPN, failed and cancelled, wrong amount), with the gateway faked as exam order tests do;
  the existing `LiveExamOrder*IT` unchanged and green.

**M2. Locks and exam grants.**
- Lock is computed (`LmsStanding`), never stored.
- Exam grants (plan section 6 rule 5): at enrolment, each paid EXAM item (exam or package) gives a `COURSE` grant with the enrolment's
  end, unless the student already holds an active grant for it. Free-in-course exams: grant when a signed-in student first opens the
  item. You implement F's `LmsExamGrants` (`@Primary`): `grantForEnrolment`, `ensureFreeGrant`, `sync`. P calls the interface (free
  enrol, item detail); you call it after your own payments, voids, refunds, revokes and extends.
- Daily job at 00:05 Dhaka, and at once after every payment, void, refund, revoke and extend: revoke the course's own grants of a
  locked, ended or revoked enrolment (reason `course instalment overdue` / `course access ended`); restore with a new grant keeping
  the old start when it opens again. Never touch a grant the course did not make.
- Reminders from the same job: due in 3 days, due today, overdue, locked, access ending in 7 days, each once per part (keyed in the
  notice). `LmsNotices.*`.
- Tests: `LmsLockIT` (dates across Dhaka midnight, grace, unlock by payment), `LmsExamGrantIT` (grant, skip when held, revoke on lock,
  restore keeps start, removal of an exam item keeps grants), `LmsReminderJobIT`.

**M3. Staff money and access.**
- Enrolments list and detail (`LmsStaffEnrolment` with progress from `lms_progress`), office payment (System Admin entry gets
  `TO_REVIEW` and `LmsNotices.paymentToReview`), void (Master Admin, reason), mark reviewed, extend, revoke, refund (records a refund
  row and revokes), grants (one student or a batch's active admissions; FREE, PRICE full, PRICE with parts), students search, batches.
- Finance: course income as its own line in the finance summary and lists (`finance/**`), counting non-voided payments minus refunds.
  Payment records page: course office payments editable through `payment_edits` kind `COURSE`, as other kinds.
- Tests: `LmsStaffEnrolmentIT`, `LmsOfficePaymentIT` (record, review flag, void relocks), `LmsGrantIT` (one, batch, skip existing,
  custom parts), `LmsRefundIT`, `LmsFinanceIT` (totals with an exam payment and a course payment), and the touched finance ITs green.

## Not yours

Course content (S), what students see (P, except the free-grant call above), notices text (C).
