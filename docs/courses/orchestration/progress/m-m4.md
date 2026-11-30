# M4: phase 3 money gaps G1, G6, G3 (agent M4)

## Built

- **G1, Payment records kind `COURSE`** (`offline/PaymentRecordService`, `PaymentRecordController`):
  - `COURSE` is in `KINDS` (correctable) and `INCOME`. Listed for anyone with `LMS_PAYMENT_RECORD` (Master and System Admin).
  - `COURSE_ROWS`: `lms_payments` rows that are not refunds. Office rows are editable; online rows (`SSLCOMMERZ`, shown as method `ONLINE`) are listed with `editable: false`. A voided row shows `VOIDED`.
  - Correction: `statusOf` refuses a refund (404) and an online row (409) before any change. Apply calls the new `LmsOfficeService.correctPayment`.
  - Only the Master Admin approves (`OFFLINE_FEE_APPROVE`, as the other kinds). A System Admin's correction waits as PENDING.
- **Self-decision guard**: `finalizeEdit` and `rejectEdit` refuse (403 `ACCESS_DENIED`) when the actor is the person who asked for the correction. This applies to all kinds; it cannot trigger on existing data, since only System Admins create PENDING rows and only the Master Admin decides them.
- `lms/money/LmsOfficeService.correctPayment(paymentId, amount, paidOn, method, reference, note)`: a refund, an online row or a voided row is refused. The amount may be at most the enrolment's due plus the old amount (400 with field `amount` otherwise). The day must not be in the future. Then the row is updated and `LmsExamGrants.sync` runs in the same transaction.
- **G6, names on course payments** (`lms/money/LmsPaymentReader`): `recordedBy` is `admin_profiles.full_name` of the recorder, `""` when there is no profile, `null` for online payments. It is shown on the student's `/me/lms/payments` and on the staff enrolment and payments views.
- **G3, one student's enrolments** (`GET /api/v1/staff/lms/students/{id}/enrolments`, `LmsStaffMoneyController`, `LmsStaffEnrolments.ofStudent`): newest first by `startedAt`, revoked ones included. 404 for an unknown user; 403 for Instructor and student.

## Decisions

1. **No migration.** The correction time for a course row is the latest FINALIZED `payment_edits` row for it (a subquery), not a new `corrected_at` column. V111 and V112 are untouched.
2. **Refunds are not listed** in the COURSE kind (they are not payments). Finance keeps them as `COURSE_REFUNDS`.
3. **Batch and category filters leave course rows out.** A course has no batch, and its `lms_categories` id is not an exam category id, so a category filter never matches it.
4. **G3 gate is `LMS_PAYMENT_RECORD`, not `LMS_READ`.** The contract text said `LMS_READ` with Instructor 403. An Instructor holds `LMS_READ`, so the gate has to be the money permission to give 403. Master and System Admin get 200.
5. **`PaymentRecordService` now takes `LmsOfficeService`** (a new `offline` to `lms.money` dependency). Its only construction is by Spring, so no call site changed.

## Tests

- Run 1 (`-ResetDb`, 14 classes): **110 tests, 4 failures**, all in the new `LmsCoursePaymentRecordsIT`. The cause was the missing `@SpringBootTest(properties = "app.courses.enabled=true")`, so the LMS routes answered 404 (the switch is off by default). Fixed.
- Run 2 (`LmsCoursePaymentRecordsIT` alone): 9 pass, 1 error in my own assertion (`recordedBy` is absent from the JSON when null, so `get()` returned null). Fixed with `hasNonNull`.
- Run 3 (`LmsCoursePaymentRecordsIT` alone): **10 of 10 pass**.
- Run 1 classes, all green except the new IT: `PaymentRecordKindsIT`, `InstallmentPlanIT`, `OfflineAdminIT`, `AuditLogIT`, `LmsOfficePaymentIT`, `LmsStaffEnrolmentIT`, `LmsRefundIT`, `LmsGrantIT`, `LmsFinanceIT`, `FinanceIT`, `LmsOrderIT`, `LmsOrderCallbackIT`, `LmsLockIT`.
- Not run: the `LiveExam*` exam-order classes (`LiveExamPurchaseIT`, `SslCommerzGatewayTest`). This slice does not touch exam order code, and the exam Payment history ITs (`PaymentHistoryIT`) were not in the list.
- `PaymentRecordKindsIT`: the expected-kinds set gained `COURSE` (G1 is an intended change). It still rejects CLASS and OTHER, and its assertions are otherwise unchanged.
- `AuditLogIT`: new `// LMS-M4` block with the G3 route.
- Test file: `api/src/test/java/com/coachingcenter/api/lms/money/LmsCoursePaymentRecordsIT.java` (10 tests: office row, online and refund rows, correction waits and approval, self-decision guard, online and refund refusal, owed and past-today limits, voided, standing and grant sync, empty name for an unnamed recorder, G3 route and its 403/404).

## Open questions

- The web's COURSE row uses method `ONLINE` for SSLCOMMERZ rows, as the exam rows do. W4 needs to label it.
- `LmsExamGrants.sync` is asserted with a mock in the new IT. The real grant revoke and restore after a correction are covered by the existing `LmsLockIT` and `LmsExamGrantIT`, which were not rerun.
