# Findings B2

### B2-01  Staff menu does not show 'Changes waiting' for a course with staged changes
- Severity: ux
- Where: http://localhost:3000/staff/courses · role master · desktop · en
- Steps: 1. Log in as Master Admin (master). 2. Open Courses in the left menu (/staff/courses) with QA Course A holding staged changes from System Admin (staff1).
- Expected: 'Changes waiting' shown in the staff menu (plan B2 step 3), not only on the course row.
- Actual: The left menu's Courses item has no badge or text. The 'Changes waiting' pill is only on the QA Course A row in the table. The menu does show a count for Submissions (3) but nothing for Courses. The bell does list the change (see B2-02).
- Evidence: shotsB2-3-course-list-desktop-en.png (menu and row); menu text read from the page has no changes wording
- Notes: Judgement: the data is right, so this is ux, not a blocker. Check whether the plan means the menu badge or the bell; the bell part passes.

### B2-02  Two identical 'changes waiting' notices for one set of staged changes
- Severity: ux
- Where: http://localhost:3000/notifications · role master · desktop · en
- Steps: 1. Log in as staff1 (System Admin) and open QA Course A. 2. Change the short summary (English) and click Save. Then, on the Classes and exams tab, move QA Notes up one place and click Save. 3. Log in as Master Admin, click the bell, read the notices (All).
- Expected: One notice that the course has changes waiting for the Master Admin to publish, not repeated for each save.
- Actual: Two rows with the same text, both 'Changes to QA Course A are waiting for the Master Admin to publish.' with the same time, 30 November, 2:39 AM. The bell shows 17 unread.
- Evidence: shotsB2-3-bell-open-desktop-en.png; the two rows are the top two
- Notes: Each save creates a notice. Duplicates add noise for the Master Admin; the orchestrator should decide whether one notice per course is wanted.

### B2-03  Changes tab shows a raw translation key as the heading of the summary change
- Severity: bug
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (Changes tab) · role master · desktop · en
- Steps: 1. Log in as staff1 (System Admin), open QA Course A, change the short summary (English) to a new text and Save. 2. Log in as Master Admin, open QA Course A, click the Changes tab.
- Expected: A readable heading for the changed field, such as 'Short summary (English) changed'.
- Actual: The heading reads exactly: "courses.changes.fields.summaryEn changed", followed by Before (struck through) and Now lines. The Before and Now text is right.
- Evidence: shotsB2-4-changes-tab-desktop-en.png; the key is also in the page text read from the page
- Notes: Same kind of problem as B1-05 (raw key) but a different key: a missing label in the change list. Guess: the field label for summaryEn is missing from the English messages.

### B2-04  Changes tab says only 'Items were reordered' and does not name the moved item or its old and new place
- Severity: bug
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (Changes tab) · role master · desktop · en
- Steps: 1. Log in as staff1 (System Admin), open QA Course A, Classes and exams tab, click Move up on QA Notes (it moves above QA Live Class), Save. 2. Log in as Master Admin, open QA Course A, click the Changes tab.
- Expected: The change list names the moved item (QA Notes) with its place before and after, so the Master Admin can judge it before publishing.
- Actual: The only line for the move is "Items were reordered". No item name, no before or after order.
- Evidence: shotsB2-4-changes-tab-desktop-en.png (third card)
- Notes: The Master Admin has to compare the Classes and exams tab against the live course by hand to find what moved.

### B2-05  Public course page shows 'PDF · PDF' for a PDF material
- Severity: ux
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 · role visitor · desktop · en
- Steps: 1. Open the public page of QA Course A (visitor, not signed in). 2. Look at the row QA Notes in QA Chapter 1.
- Expected: The row shows the kind once, for example 'PDF' (or 'Material · PDF').
- Actual: The row reads "QA Notes" then "PDF · PDF".
- Evidence: shotsB2-5-visitor-public-page-desktop-en.png (QA Notes row)
- Notes: Looks like the type label and the file format both say PDF.

### B2-06  'Discard saved changes' removes the staged changes at once, with no confirmation
- Severity: ux
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (Changes tab) · role master · desktop · en
- Steps: 1. Log in as staff1 (System Admin), open QA Course A, change the short summary (English) and Save. 2. Log in as Master Admin, open QA Course A, Changes tab, click 'Discard saved changes'.
- Expected: A confirmation before the staged changes are thrown away (Publish has one: 'Publish the changes? 2 changes go to students now.').
- Actual: No dialog. The staged changes were removed at once (DB staged_draft null afterwards, the Changes tab says 'No changes'). There is no undo.
- Evidence: shotsB2-7-master-after-discard-desktop-en.png; db: staged=false after the click
- Notes: Judgement: the change was a test change, so no data was lost in practice. A ux item, as a discard cannot be undone.

### B2-07  Refused course address shows a generic 'Try again' message, not that access is not allowed
- Severity: ux
- Where: http://localhost:3000/staff/courses/5eb8cae6-343e-45ce-82fb-9301fc8c9e03 · role instructor · desktop · en
- Steps: 1. Log in as instructor1 (teacher not linked to QA Course B). 2. Type the address /staff/courses/5eb8cae6-343e-45ce-82fb-9301fc8c9e03 (QA Course B) into the address bar.
- Expected: A readable message that the course is not available to this account (a refusal, not a retry problem).
- Actual: The page shows a bar with the text "Try again. If the problem stays, come back in a little while." and a Try again button. The API answered 403 ACCESS_DENIED ("Access is denied."). No crash, no page title or breadcrumb.
- Evidence: shotsB2-9-instructor1-course-B-desktop-en.png; network: GET http://localhost:8092/api/v1/staff/lms/courses/5eb8cae6-343e-45ce-82fb-9301fc8c9e03 -> 403 {"code":"ACCESS_DENIED"}; console: "Failed to load resource: the server responded with a status of 403"
- Notes: The access refusal itself is right (plan B2 step 9 passes). Only the words are wrong: a retry will not change a 403.

### B2-08  Empty course list for a teacher with no courses says 'Start with the first one using New course', but there is no New course button
- Severity: ux
- Where: http://localhost:3000/staff/courses · role instructor (instructor2, not linked) · desktop · en
- Steps: 1. Log in as instructor2 (not linked to any course). 2. Open Courses in the left menu (/staff/courses).
- Expected: An empty state that matches what this role can do (no pointer to a button this account does not have).
- Actual: "No courses yet" and "Start with the first one using “New course”." There is no New course button on the page or in the menu.
- Evidence: shotsB2-10-instructor2-list-desktop-en.png
- Notes: No error page and no crash (step 10 passes). Only the wording points to a button that is not there.

### B2-09  Grant page calls the batches API for a System Admin and gets 403 (console error)
- Severity: bug
- Where: http://localhost:3000/staff/courses/grant · role sysadmin (staff1) · desktop · en
- Steps: 1. Log in as staff1 (System Admin). 2. Open /staff/courses/grant.
- Expected: The page refuses in words ('Only the Master Admin can give a course...') and does not call a batches API that this role is refused.
- Actual: The refusal text is shown correctly. But the page also requests GET /api/v1/staff/lms/batches, which answers 403 {"code":"ACCESS_DENIED","message":"Access is denied."}, and the browser logs "Failed to load resource: the server responded with a status of 403".
- Evidence: shotsB2-14-sysadmin-grant-desktop-en.png; network: GET http://localhost:8092/api/v1/staff/lms/batches -> 403 ACCESS_DENIED; console: "Failed to load resource: the server responded with a status of 403"
- Notes: The refusal itself passes. This is a console error and an unexpected 403 from a page the role should not load data for. Not checked whether a Master Admin sees batches here (not needed for B2).

### B2-10  A package item shows as a 0-exam package on the public course page (the package has 6 exams)
- Severity: bug
- Where: http://localhost:3000/courses/<QA Course A> · role visitor · desktop · en
- Steps: 1. Open the public page of QA Course A. 2. Look at the package item (QA package A).
- Expected: The package shows its 6 exams.
- Actual: The page shows a 0-exam package (reported by the B2 agent). The database has 6 live exams in QA package A.
- Evidence: sql: select count(*) from live_exam_package_exams where module_id = '8cb744ba-4784-4807-b2a4-276c9e94d8a5' and removed_at is null -> 6
- Notes: Added by the orchestrator after checking the B2 report.
- Orchestrator: cause confirmed in api/.../lms/learn/LearnExamRefs.java:35, which counts live_exams.module_id instead of the memberships in live_exam_package_exams (the staff picker counts memberships).
