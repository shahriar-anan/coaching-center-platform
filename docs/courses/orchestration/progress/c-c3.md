# C3: notices and mail, LmsNotices implementation (agent C, 25 Nov 2026)

## Built

- Migration `V112__lms_notices.sql`: `student_notices.lms_course_id` and `lms_item_id` (course and class links for course notices); table `lms_job_runs` (last run of the new-class job).
- `lms/community/LmsNoticeWriter`: `@Primary` implementation of all 14 `LmsNotices` methods.
  - Student notices with `StudentNoticeWriter.course`: enrolled, payment received, instalment due soon, due today, overdue, locked, unlocked, access ending, new classes (once a Dhaka day per student and course, linked to the first class), question answered, announcement (per enrolled student).
  - Mail through `ExamMailQueue.enqueueCourseMail`, only for a receipt (`COURSE_RECEIPT`), due soon, overdue, and locked. Mail needs a verified address.
  - Staff notifications: `COURSE_QUESTION` (admins and linked instructors), `COURSE_CHANGES_WAITING` (Master Admin), `COURSE_PAYMENT_TO_REVIEW` (Master Admin).
  - Keys: enrolment id; payment id; `enrolment:seq:dueOn` for an instalment; `enrolment:day` for lock and unlock; `course:student:day` for new classes; `announcement:student`.
  - An instalment notice and its mail are written only while part of the instalment is uncovered (paid total spent on earlier parts first).
- `lms/community/LmsNewItemsJob`: hourly (switch on only), window since the last run, items by the later of available-from and first-live. The first run only records the time, so switching on does not announce old classes.
- `ExamMailTexts`: the four course mail kinds are prepared at send time. Each is checked again (voided or refunded receipt, covered instalment, revoked enrolment, nothing owed) and skipped if no longer true.
- `EmailTemplates`: `courseReceipt`, `courseInstalmentReminder`, `courseLocked` (Bangla and English, link to `/my-courses`).
- `StaffNotificationKind`: `COURSE_CHANGES_WAITING`, `COURSE_QUESTION`, `COURSE_PAYMENT_TO_REVIEW`.

## Files outside lms/community (touched, as the spec allows)

- `exams/StudentNoticeWriter`: public class; COURSE kinds as constants; `course(...)` insert method.
- `exams/ExamMailQueue`: public class; `enqueueCourseMail(kind, key, studentId)`.
- `exams/ExamMailTexts`: `JdbcTemplate` in the constructor; course mail branch.
- `common/mail/EmailTemplates`: three course templates.
- `staffnotifications/StaffNotificationKind`: three kinds.
- `StaffNotificationWriterTest`: the expected kind list gets the three new kinds.
- `AuditLogIT`: C2 routes added to the `// LMS-C` block.
- `LmsAnswerIT` (own): asserts the COURSE_QA_ANSWERED notice.

## Tests

Run through `lms-mvn.ps1 -Agent C`:
- `LmsNoticesIT` 11 tests, all passing (after two fixes: a second student for the paid enrolment, and the notice keys).
- `LmsAnswerIT` 7, passing.
- Existing classes touched: `EmailTemplatesTest` 13, `ExamMailHourGateTest` 1, `InstallmentNoticesTest` 6, `InstallmentMailDeliveryIT` 5, `InstallmentReminderIT` 6, `StudentNoticeGroupIT` 4, `StudentNoticeWriterNr01IT` 3, `StaffNotificationIT` 7, `LiveEvaluationIT` 64, all passing. `StaffNotificationWriterTest` 8, passing after its kind list was updated.

## Not covered by a test

- The rendering of the course mail (`ExamMailTexts.courseMail`) runs only when the mail scanner sends a row. The tests check that the rows are queued, not that the text renders. A send-time test should be added in the exams area.

## Open questions for the orchestrator

1. **Student inbox**: `StudentInboxService.NoticeView` has no course block. The web needs the course id, its titles, and the class id to link a course notice. Course notices appear in the inbox list today, with no link data. This needs an owner (exams area, or the orchestrator) and a contract entry.
2. **Staff links**: notifications link to `/staff/courses/{id}` and `/staff/courses/{id}/students/{studentId}`. The web (W) must have those pages.
3. **Overdue**: the contract says a notice per part, once. A weekly reminder would need a week in the key; not built.
4. **Lock mail**: keyed per enrolment per day, so a lock, an unlock, and a lock again in one day send one mail.
