# G4 rollback and G5 migration rehearsal (30 Nov 2026)

Local copy of the production dump of 29 Nov 20:30 (`cc_qa_prod`, port 8093, exam jobs and staff-pay jobs off, no mail, gateway at a
dead address, throwaway payout key). Copy and scratch folder deleted afterwards. Counts and status codes only.

## G5: migration with the new release (jar of `lms/integration`, code as of 30 Nov 05:34)

| Check | Result |
|---|---|
| 107.2 to 112 | Applied, started, 0 error lines |
| Counts before and after (users, grants, revoked grants, notices, outbound mail, payment edits, offline fees, paid exam orders, accounting entries, reviews, favourites, with money totals) | Identical |

## G4: rollback to the live release after course use

Course data made with the new release, courses on: one published course with an exam item, one priced grant, office payments by the
Master Admin and a System Admin, a staged change. This gave 1 enrolment, a course exam grant, course notices, a course receipt in
the mail queue and the staff notification kinds `COURSE_CHANGES_WAITING` and `COURSE_PAYMENT_TO_REVIEW`.

| Check | Result |
|---|---|
| Live jar `api-ca7f97ae.jar` on the database at 112 | Validates, warns the schema is newer, starts, 0 error lines |
| As Master Admin and as the student with the course: sign-in, session, exam access, the granted exam, exam lists, notices, routine, orders, favourites, Finance, Payment records, staff notifications and count, accounting, audit log, student access (24 calls) | All 200 |
| New release, same calls | All 200 |
| New release started again on the same database | Starts, no migration |

Differences on the old release, as expected: course payments are not in Finance or Payment records (88 rows against 90), and course
grants are not listed on the staff student page.

**From the old code (not exercised here, jobs were off):**
- The mail worker marks an unknown mail kind as skipped, so queued course mails are dropped, not retried.
- The old release treats a course grant like a bought exam: the student **keeps** the exam, and a course lock or end date is not
  enforced. After a rollback with course students, revoke those grants by hand if that matters
  (`update live_exam_grants set revoked_at = now(), revoke_reason = 'rollback' where source = 'COURSE' and revoked_at is null`).

**Verdict: G4 and G5 pass.** If code under `api/` changes after this, repeat both with the release jar.
