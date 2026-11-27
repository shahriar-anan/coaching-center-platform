# M2: locks and exam grants (agent M)

## Built

- `exams/LiveExamCourseGrants` (public, new): the COURSE grants of an enrolment. `grantExam` and `grantPackage` skip a student who can already sit the exam or hold the package, retire a run-out grant first (as a purchase does), and write the grant with source COURSE, the enrolment id and the enrolment's end. `revoke(enrolment, reason)` revokes only the enrolment's own COURSE grants. `restoreLocked` writes a new grant for each grant a lock revoked (old start and end kept), skipping any target the student holds by another route. It flushes after the revoke so a read in the same transaction sees it.
- `exams/LiveExamAccess` (COURSE rules, additive): COURSE is its own source label and precedence (after MANUAL). A COURSE grant's end is its `access_ends_at` only: null means it never ends. Without this, a lifetime enrolment would have taken the exam's own access window.
- `exams/LiveExamGrant`: `SOURCE_COURSE`, and the `lmsEnrolmentId` mapping of `lms_enrolment_id` (V108). `LiveExamGrantRepository.findByLmsEnrolmentId`.
- `lms/money/LmsExamGrantService` (`@Primary`, implements `LmsExamGrants`): `grantForEnrolment` (every paid EXAM item, exam or package), `ensureFreeGrant` (a free-in-course exam opened by a signed-in student: granted once, no end), `sync` (REVOKED → "course enrolment revoked", ENDED → "course access ended", LOCKED → "course instalment overdue"; any open state restores the lock's grants and sends `unlocked` after commit).
- `lms/money/LmsDailyJob`: `@Scheduled` cron `0 5 0 * * *` in Asia/Dhaka, gated by the switch. For every live enrolment: `sync`, then the reminders on their exact day only: `instalmentDueSoon` (3 days before due), `instalmentDueToday`, `instalmentOverdue` (the day after due), `locked` (on the lock day), `accessEnding` (7 days before the last day). PAID parts get nothing. One enrolment's failure is logged and the pass goes on.
- The lock is still computed (`LmsStanding`), never stored.

## Decisions

1. A COURSE grant with no enrolment end (lifetime) has no end at all, not the exam window (see LiveExamAccess above).
2. Free-in-course grants have no end and no enrolment, as a free exam has none.
3. Revoke reasons are the course's: the lock reason is the only one restore undoes. A refund (M3) uses the enrolment's revoke with its own reason.
4. Reminders fire on exact days, so each part gets each once from this job; the notices area still keys them by part as the contract says.
5. `LmsExamGrantService.sync` is called inside the caller's transaction (payments, office writes), so money and grants change together.

## Tests

- `LmsLockIT` 7/7: the lock day (due + grace + 1), the grace window, the midnight boundary in Dhaka (a dedicated zone-aware test clock, because the shared `MutableClock.withZone` ignores the zone), a payment opening a locked enrolment, due soon and due today, revoked, ended.
- `LmsExamGrantIT` 9/9: grant at enrolment, the grant ends with the enrolment, skip and no touch when held, lock revokes only the course's own grant with its reason, restore keeps the old start, ended reason, removing an item keeps its grant, free in-course exam once, paid package.
- `LmsReminderJobIT` 6/6: due soon, due today and overdue each on its day; a paid part gets nothing; the lock notice on the lock day; the access-ending notice; ordinary days send nothing; the switch-off daily run does nothing.
- Existing exam access suites touched by the COURSE rules, all green: `AccessWindowTest` 8, `AccessExpiryIT` 18, `ExpiredAccessIT` 1, `ArchivedPackageAccessIT` 1, `StudentAccessIT` 3, `RetakeGrantBySystemAdminIT` 1, `WrittenRetakeGrantIT` 3, `PublicAccessIT` 4, `LiveGrantAdminIT` 13; and `LmsStandingTest` 17, `LmsAccessTest` 7.
- First M2 run: 137 tests, 3 failures in my new classes (a Dhaka-zone test clock, a missing flush in `revoke`). Both fixed; the rerun with M3 was green.

## Open questions

- `LiveExamOverlaps` labels a COURSE grant "ONLINE" (its overlap check for purchases). Left as is; tell me if it should say COURSE.
- After-commit notices (`enrolled`, `paymentReceived`, `unlocked`, `paymentToReview`) are not asserted in the integration tests: the test transaction never commits. The reminders, which are called directly, are asserted.
