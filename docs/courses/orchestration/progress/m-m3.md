# M3: staff money and access (agent M)

## Built

- `lms/money/LmsOfficeService`: office payment (CASH, BKASH, NAGAD, ROCKET, BANK; System Admin entries `TO_REVIEW` with the `paymentToReview` notice; amount and day checked; then `sync`), void (reason required; a waiting review becomes REVIEWED; `sync`), mark reviewed, extend (a past day refused), revoke (reason required), refund (a refund row, then the enrolment revoked with "Refunded"; amount at most what was paid; `sync`). Each write is audited with `AuditRecorder.record(action, entityType, id)`; the actions are `LMS_*` strings (the shared class is not changed).
- `lms/money/LmsGrantService`: grant to one student or to every ONBOARDED admission of an offline batch (source BATCH, `batch_id`); FREE, FULL (one part due today) or CUSTOM (a plan of parts); a student with a live enrolment is skipped; a DRAFT course is refused; the paid exam grants and `sync` run for each new enrolment.
- `lms/money/LmsStaffEnrolments`: the course's enrolments (revoked ones included) and one enrolment (instalments, payments, the lock day, progress per class). Progress from `lms_progress`: a class by the seconds covered (merged ranges, over the duration), a material or anything else by done; the course percent counts done classes and materials, not exams.
- `lms/money/LmsStaffDirectory`: student search (2+ characters; name or phone, dashes ignored; at most 20) and the offline batches with their onboarded students.
- `lms/money/LmsPaymentReader`: `ofEnrolment` and `forStaff(review)` with the student's name.
- `lms/money/LmsStaffMoneyController`: the staff routes of contracts section 3, each with its permission from section 4 (`LMS_PAYMENT_RECORD` reads and office payments; `LMS_PAYMENT_VOID` void and review; `LMS_GRANT` extend, revoke, grants and lookups; `LMS_REFUND` refund). Writes return 204.
- `finance/FinanceService`: two sources, `COURSE_PAYMENTS` (income: non-voided payments) and `COURSE_REFUNDS` (expense). Refunds are their own line because a source total takes one direction.

## Tests (run through the runner, not -Full)

- `LmsOfficePaymentIT` 6/6: master and system admin entries, review, the amount and day refusals, online method refused, void needs a reason and makes the enrolment owe again (LOCKED after the lock day), void marks a review as reviewed.
- `LmsRefundIT` 4/4: partial refund row and revoke with "Refunded", amount above paid refused, reason required, refund of nothing paid refused.
- `LmsGrantIT` 6/6: free, a price at once, a plan of parts, a second grant skipped, a draft refused, a batch grant to onboarded admissions only.
- `LmsStaffEnrolmentIT` 5/5: course list with revoked rows, detail (instalments, payments, lock day, name), progress 50% and 100% from seconds and done, unknown enrolment.
- `LmsFinanceIT` 1/1: course payments as income, refund as expense, a voided payment counts for nothing.
- Touched finance suite, green: `FinanceIT` 10. The M2 and M1 suites in the same run are green as listed in the M2 note.

## Not built (open, for the orchestrator)

1. **Payment records page, course kind.** `offline/PaymentRecordService` (kinds FEE, CLASS, DIRECT, OTHER with per-kind SQL and an approval workflow over `payment_edits`) has no COURSE kind yet. The V108 check already allows `payment_edits.kind = COURSE`. This needs a COURSE_ROWS select, the kind in KINDS and INCOME, the current/apply/person/payload cases, and a permission for the kind. I did not do it in this slice; it is the largest item left in M3.
2. **Staff names on payments.** `LmsPaymentView.recordedBy` is null everywhere (student and staff). A name source for staff is needed (the users table has none); until then the staff list shows the recorder's role only.
3. **Web labels for the new finance sources** `COURSE_PAYMENTS` and `COURSE_REFUNDS` (W).

## Decisions and notes

1. Office and staff writes are audited with the course's own action names (`LMS_PAYMENT_RECORD`, `LMS_ENROLMENT_REFUND`, and so on). No change to `AuditRecorder`.
2. Every write that changes money or access calls `LmsExamGrants.sync` in the same transaction.
3. The staff routes check permissions in the controller (`PermissionChecker`), as the offline controllers do. No MockMvc test of the 403s yet: the route tests are service-level.
4. Notices from `LmsAfterCommit` are not asserted in the ITs (see M2 note).
5. The payment and void rules repeat the refusal keys of the preview (`amount`, `amountOverDue`, `paidOnFuture`, `reasonRequired`, `refundAmount`, `extendPast`, `grantDraft`).
