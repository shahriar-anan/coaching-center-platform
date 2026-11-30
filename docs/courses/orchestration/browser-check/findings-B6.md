# Findings B6

### B6-01  Enrolment page labels the amount still owed as 'When'
- Severity: ux
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/students/a1ba573c-f594-4971-a990-33e774ea43e5 · role master · desktop · en
- Steps: 1. Sign in as Master Admin. 2. Open QA Course A, Students tab, then the row for student5 (নাসরিন সুলতানা). 3. Read the header facts: Agreed total, Paid, then the fact after Paid.
- Expected: The fact that shows the amount still owed is labelled as owed (for example 'Owed' or 'Left to pay', as on the Students tab and My courses).
- Actual: The fact reads 'When' with the value ৳0.00 (amount owed). The Bangla label is কবে ('when'). The Students tab of the same course uses 'Owed' for the same figure.
- Evidence: shotsB6-2-student5-enrolment-desktop-en.png; i18n en/courses.ts line 549 dueLabel: "When"; bn/courses.ts line 552
- Notes: Same figure is shown as 'Left to pay' on My courses (B5-04/B4 notes). Wording only; the number is right.

### B6-02  Grant toast says '1 students' for one student
- Severity: ux
- Where: http://localhost:3000/staff/courses/grant · role master · desktop · en
- Steps: 1. Sign in as Master Admin. 2. Open Give a course (Courses, Give a course, or /staff/courses/grant). 3. Course: QA Course A. Give it to: One student. Find a student: 01711000012, pick the result. Money: In instalments (2 parts of 1,000). Click Give course.
- Expected: Toast reads '1 student given the course, 0 were already enrolled' (singular when the count is one).
- Actual: Toast reads '1 students given the course, 0 were already enrolled'. The batch grant of two students reads '2 students given the course, 0 were already enrolled' (correct plural).
- Evidence: shotsB6-3-grant-student2-after-submit-desktop-en.png
- Notes: Wording only. The English string is 'granted' in web/src/i18n/messages/en/courses.ts (courses.staff.granted) with no plural rule.

### B6-03  Payment-to-review notification says 'A student recorded' for a payment that System Admin recorded
- Severity: bug
- Where: http://localhost:3000/staff/notifications · role master · desktop · en
- Steps: 1. Sign in as System Admin (staff1) and record an office payment on student2's enrolment in QA Course A (1,000, bKash, reference QA-B6-REF-1). 2. Sign in as Master Admin, open /staff/notifications (bell).
- Expected: The notification names who recorded the payment (the System Admin, here Staff One) and the amount, for example 'Staff One recorded a course payment of ৳1,000.00 to review.'
- Actual: 'A student recorded a course payment of ৳1,000.00 to review.' (30 November, 3:41 AM). Nobody was a student in that action; the payment row says recorded_by_role SYSTEM_ADMIN and the enrolment page shows 'Taken by: স্টাফ এক · To review'.
- Evidence: shotsB6-4-notifications-master-desktop-en.png; sql: select receipt_no, recorded_by_role, review_status from lms_payments where receipt_no='CR-2026-000006' -> CR-2026-000006|SYSTEM_ADMIN|TO_REVIEW; enrolment page after record shows 'স্টাফ এক · To review'
- Notes: Guess: the template is COURSE_PAYMENT_TO_REVIEW ('{person} recorded ...', web/src/i18n/messages/en/staffNotifications.ts line 43) and the {person} value is taken from the student name or a generic 'A student' fallback in the web code. The API sends studentName (LmsNoticeWriter.java line 289) and not the recorder's name.

### B6-04  Student's staff page says 'no access yet' under Exam access although the course gives access to its exam and module
- Severity: bug
- Where: http://localhost:3000/staff/students/50000000-0000-4000-8000-000000000006 · role master · desktop · en
- Steps: 1. Sign in as Master Admin. 2. Open Students, then student6 (আরিফ হোসেন), or go to /staff/students/50000000-0000-4000-8000-000000000006. 3. Read the Exam access section and the Courses section.
- Expected: Exam access lists the exam QA Written Live Test 2 and the module that QA Course A gives (source: course, open until 30 November 2027), as it does for the student (B4 exam page 'You have access').
- Actual: Exam access: 'This student has no access yet.' The Courses section shows QA Course A, ৳4,500.00 paid, Fully paid, in the same page.
- Evidence: shotsB6-9-student6-staff-page-desktop-en.png; sql: select scope, source, access_ends_at from live_exam_grants where student_id=student6 -> EXAM|COURSE|2027-11-30 (exam 5ee192ab...), MODULE|COURSE|2027-11-30 (module 8cb744ba...); EXAM|not revoked ; MODULE|not revoked
- Notes: Staff could decide to grant access by hand, believing the student has none. Not checked whether other students with course access show the same (student3 and student5 pages were not opened for this).

### B6-05  Voided course payment still shows '+' and green as money in in the Payment records list
- Severity: ux
- Where: http://localhost:3000/staff/payment-records · role master · desktop · en
- Steps: 1. Sign in as Master Admin (after B6 step 6 voided CR-2026-000006). 2. Open Payment records, Source: Course payment (period This month).
- Expected: The voided row is clearly not money in: no plus sign and no green amount, or struck through (the summary line already leaves it out).
- Actual: Row CR-2026-000006 shows '+৳1,000.00' in green with status pill 'Voided', while the summary line says '6 payments · money in ৳13,500.00' (the voided 1,000 is left out).
- Evidence: shotsB6-10-payment-records-course-desktop-en.png; sql: lms_payments CR-2026-000006 voided_at set; summary 13,500 = the five approved rows
- Notes: The totals are right; only the row display of a voided payment is misleading.

### B6-06  After the course refund, student2 can still sit the course exam through an older hand grant (decision for the owner)
- Severity: bug
- Where: http://localhost:3000/exam/5ee192ab-721e-4a2e-a892-cff4cc6ad377 (QA Written Live Test 2) · role student2 · api GET /api/v1/me/live-exam-access
- Steps: 1. Master Admin refunds student2's QA Course A enrolment in full or in part (B6 step 13: 300 of 900, reason given, enrolment becomes Cancelled). 2. Sign in as student2 and call GET /api/v1/me/live-exam-access (or open the exam page). 3. Read the exams list.
- Expected: If the course refund is meant to close the course exam (the step says so), no access to QA Written Live Test 2 remains, unless a hand grant is deliberately kept; the owner decides.
- Actual: exams: [ {examId 1b35c82b-... (in module 8cb744ba-...), via MANUAL, grantedAt 2026-11-12, expired false}, {examId 5ee192ab-... (QA Written Live Test 2), via MANUAL, grantedAt 2026-11-12, expired false} ]. The course's own grant (source COURSE, module 8cb744ba) was revoked at the refund (revoke reason 'course enrolment revoked'), but the MANUAL EXAM grant was not touched. The course enrolment for student2 is gone (GET /api/v1/lms/courses/... enrolment null; /api/v1/me/lms/courses returns []).
- Evidence: api: GET /api/v1/me/live-exam-access (student2) -> 200 with the two MANUAL rows above; sql: select scope, source, revoked_at from live_exam_grants where student_id = student2 -> EXAM|MANUAL|null (5ee192ab), MODULE|COURSE|revoked 2026-11-30 03:48:02
- Notes: The MANUAL grants were made by staff on 12 Nov 2026 (earlier stage), not in this stage. Hand grants are separate from course grants by design (LmsExamGrantService revokes only source COURSE), so this may be intended. It is a question of whether a refund should also close the exam; the student has been refunded for the course.

### B6-07  Refund row is saved as method 'Bank' with the reason in the reference field, and the enrolment page shows neither the reason nor the method choice
- Severity: bug
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/students/9b007ddb-128f-4156-b63a-034b56bbe53f · role master · desktop · en
- Steps: 1. Sign in as Master Admin. 2. Open student2's enrolment (রিনা বেগম) and click Refund. 3. Enter 300 and reason 'QA B6 check: partial refund after the payment correction', then Give a refund?.
- Expected: The refund is recorded with the method the money went out by (the dialog should ask, or use the method of the payments refunded), the reason is kept in the reason field, and the refund row shows its reason as the voided row does ('Voided: ...').
- Actual: The dialog has no method field. The refund row CR-2026-000008 is saved with method BANK (the payments were bKash) and the reason text in the reference column (note empty, void_reason empty). The enrolment page shows the refund row as '−৳300.00 | Bank | CR-2026-000008 | Master Admin' with no reason and no reference.
- Evidence: shotsB6-13-student2-after-refund-desktop-en.png; sql: select receipt_no, amount, method, reference, note, void_reason, refund from lms_payments where receipt_no='CR-2026-000008' -> CR-2026-000008|300.00|BANK|QA B6 check: partial refund after the payment correction|-|-|t
- Notes: A guess: the refund code sets method and reference in the wrong place, since the reason is not stored as a reason anywhere that the page reads. Money totals are right (Paid 600.00 = 900 - 300).

### B6-08  Cancelled enrolment still shows 'Locks on 4 December'
- Severity: ux
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/students/9b007ddb-128f-4156-b63a-034b56bbe53f · role master · desktop · en
- Steps: 1. Refund the enrolment (B6 step 13), then reload the enrolment page as Master Admin.
- Expected: A cancelled enrolment shows no lock date (nothing can be locked), or the line says it is cancelled.
- Actual: Status pill 'Cancelled', and the line under the facts still reads 'Phone: ... · Own schedule · Given by hand · Locks on 4 December'.
- Evidence: shotsB6-13-student2-after-refund-desktop-en.png
- Notes: Wording only.

### B6-09  Activity log shows course actions as raw codes and users as raw ids, and cannot be filtered to a day
- Severity: ux
- Where: http://localhost:3000/staff/audit · role master · desktop · en
- Steps: 1. Sign in as Master Admin. 2. Open Activity log (/staff/audit). 3. Read the first page (newest first) and look for a date filter.
- Expected: Actions read in words (for example 'Course grant', 'Payment voided', 'Refund given'), 'Done by' shows the person's name, and there is a way to show one day's entries (the B6 step asks for 'filtered to today').
- Actual: Action column shows LMS_GRANT, LMS_PAYMENT_RECORD, LMS_PAYMENT_VOID, LMS_PAYMENT_REVIEW, PAYMENT_EDIT_REQUESTED, PAYMENT_EDIT_FINALIZED, LMS_ENROLMENT_REFUND as codes (the page only translates the non-course actions in its list). 'Done by' and 'Id' show raw UUIDs (for example 342b31ff-8597-4f95-a59c-fc008067f3a4). The page has no filter: only 'Newest first' and 'Page 1 of 26'.
- Evidence: shotsB6-15-audit-default-desktop-en.png; web/src/app/(staff)/staff/audit/page.tsx comment 'There is no search, so no filter is drawn.'; components/staff/ops/ops-copy.ts AUDIT_ACTIONS has no LMS_ entries
- Notes: The audit entries for this check are all present on page 1 (see step 15), so the content is right; this is about reading it.
