# Browser re-check after the fixes (30 Nov 2026)

Run by the re-check agent (plan section 7). Scripts: `F:\lms-browser-check\tools\rc*.mjs`. Screenshots: `F:\lms-browser-check\shots\R-*.png`.
Rules as browser-check.md section 1. Nothing was submitted to a gateway; no code was changed.

| Finding | Result | Note |
|---|---|---|
| B7-06 | FIXED | Approve (204) then Hide (204) on the pending review of QA Course A. DB: PENDING -> APPROVED -> HIDDEN. The review is left HIDDEN. The Featured switch shows once approved, but it has no label (see B1-10). |
| B1-06 | FIXED | Item dialog has a Section select (QA Chapter 1 / QA Chapter 2). Staged a move of QA Paid Class with Save item and the draft Save, saw it under QA Chapter 2, the Changes tab reads "Item moved to another section: QA Paid Class, Before QA Chapter 1, Now QA Chapter 2". Then discarded (staged f); the item is back in QA Chapter 1. Nothing published. |
| B2-06 | FIXED | Discard saved changes now asks "Discard the saved changes?" with Cancel. Cancel kept the staged change (t); the confirm discarded it (f). |
| B1-09 | STILL BROKEN (partly) | The red message now names only "Two parts" (was Two parts and Fixed dates). Save is still refused (409, correct: Two parts ends 30 Dec). But the refusal toast still names no option: "Some due dates fall after the access end. Change the schedule." Nothing was saved (staged f). See block B1-09. |
| B5-05 | FIXED | Stored 31 Dec 00:00 now shows "30 December" on the staff enrolment header and "Access until 30 December 2026" on the student's course card (was 31 December). No new extension was made. |
| B3-14 | FIXED | student4, course B: "Access until 29 May 2027" on the course page and on My courses (stored 30 May 00:00). |
| B4-03 | FIXED | Payment history: Total paid 4,500.00, Paid orders 1, Awaiting 0 (screenshot checked). |
| B6-04 | FIXED | Staff student page lists the course-given exam access: Online course, QA package A and QA Written Live Test 2 (no "no access yet"). The "until 30 Nov 2027" date is not shown in the table (not checked as a bug). |
| B7-05 | FIXED | Locked student4 (course A): the free class Questions panel shows the old question and no "Your question" box, so nothing can be posted. Server refusal not tested (it would write a row if it were accepted). |
| B6-07 | FIXED | Refund dialog now has a Method select (Cash, bKash, Nagad, Rocket, Bank; default Cash) and a Reason field. The earlier refund row CR-2026-000008 now shows its reason ("Bank - QA B6 check: partial refund after the payment correction"). Its stored method is still Bank (old data, not changed). No refund submitted, so the save path is not checked. |
| B6-08 | FIXED | Cancelled enrolment (student2) header line reads "Phone ... Own schedule - Given by hand", no "Locks on" line. |
| B5-01 | FIXED (partly checked) | student4 (locked, course A) My courses: "The paid classes and exams are locked because an instalment is owed. Pay ৳2,000.00 and they open again at once." The amount shows. The course page check is below. |
| B1-01 | STILL BROKEN (cover only) | Teacher photo: FIXED. The Edit teacher dialog shows QA Teacher One's picture and the photo loads from the API address (no 404). The course cover is still relative: /api/v1/public/lms/files/a5e6ed7c-... answers 404 on port 3000 (200 on 8092), so the broken cover shows on the catalogue, course page and My courses. See block B1-01. |
| B1-02 | FIXED | Uploading photo.png in New teacher shows "Remove picture" and the picture; no console error ("unsafe header Date" gone). Dialog cancelled, no teacher saved. |
| B3-01 | FIXED (one teacher) | The catalogue card shows a teacher picture (QA Teacher One, the one with a photo). QA Teacher Two has no photo, so only one picture shows; not a bug in the card. |
| B1-05 | FIXED | Missing video: the message under the link box reads "The video was not found, or it is private." (was the raw key). Save item stays disabled; the dialog was cancelled. |
| B1-04 | FIXED | Clicking the "YouTube link (unlisted)" label focuses the link box; the label's for points to the INPUT. |
| B2-03 | FIXED | Changes tab heading reads "English summary changed" (was the raw key). Before and Now are right. Staged by System Admin, discarded afterwards. |
| B2-04 | FIXED | Changes tab reads "Items were reordered in QA Chapter 1" and lists the order Before and Now (QA Notes moved from 4th to 3rd). Discarded afterwards. |
| B2-07 | FIXED | instructor1 on QA Course B: "You do not have permission for this." (was the Try again text). The 403 is still in the console, as expected. |
| B2-08 | FIXED | instructor2 course list: "No courses yet. No course names you as a teacher yet." No New course pointer. |
| B2-09 | FIXED | System Admin grant page: refusal text shown; no batches request failed (no 403 logged). |
| B2-10 | FIXED | Public page: "QA package A - Exam - 5-exam package" (was 0). The database has 6 memberships; one of them (9765262f) is a DRAFT exam, so 5 published exams are counted. Judged acceptable. |
| B3-02 | FIXED | About tab, How to pay: "Two parts: 2,250 today + 2,250 on 30 December" and "Fixed dates: 3,150 today + 1,350 on 20 December" (screenshot checked). |
| B3-05 | FIXED | Visitor clicks QA Free Class: "Sign in to continue. Sign in to watch for free" (was the Try again box). The 401 for the item is still logged, as expected for a visitor. |
| B3-10 | STILL BROKEN | Non-enrolled student2 clicks the locked QA Paid Class row: nothing happens (URL stays on the course page, no prompt). See block B3-10. (student1 was not used: now enrolled.) |
| B3-15 | FIXED | Wish List has a Courses tab (1): QA Course A, Enrolled (screenshot checked as student1). |
| B4-01 | FIXED | Exam opened through a course: the badge reads "You have access - Course" (was the raw key). |
| B4-02 | STILL BROKEN | Card and My courses say "0 of 6 done"; the class header still says "2 of 6 - 0 of 8 done", and the chapter heading "8 items, 0 done". See block B4-02. |
| B4-05 | FIXED | Exam opened through the course (student6): no PRICE on the card, "Access until 30 November 2027" shown instead (screenshot checked). |
| B5-01 | FIXED | Locked notice on the course page (student4, course A): "The paid classes and exams are locked because an instalment is owed. Pay ৳2,000.00 and they open again at once." No braces. (My courses shows the same, checked earlier.) |
| B6-01 | FIXED | student5 enrolment header: the owed figure is labelled "Still owed" (was "When"). |
| B6-03 | FIXED | A new office payment by System Admin: CR-2026-000009, 100, bKash, reference QA-RC-B6-03, on student4's enrolment (owed 4,500; it is still owed, test write in cc_qa_lms, not a gateway). The top notice reads "স্টাফ এক recorded a course payment of ৳100.00 to review." (was "A student"). Older notices keep the old text, as expected. |
| B6-05 | FIXED | Payment records: the voided row CR-2026-000006 shows "৳1,000.00" in plain text, no plus, no green, with the Voided pill (screenshot checked). |
| B7-02 | FIXED (per D5) | Notices: course announcements now sit under Announcements ("Course announcement, QA Course A"). The payment, question and enrolment notices stay under Exams, as decision D5 says. |
| B7-01 | FIXED | Typing 1001 characters stops at 1000; the counter reads "1,000 of 1,000 characters" (screenshot checked). Nothing sent. |
| B7-04 | FIXED (label) | The author's faded hidden question now carries the label "Hidden by the staff". The author still sees their own hidden question and the teacher's answer; other students do not (checked before). Whether an author should see it is the owner's call. |
| B7-03 | STILL BROKEN | Announcements tab, empty (student2): "No announcements yet." then "Notices about your exams and results will show here. Pick a door to get started." with the MCQ and Written buttons. See block B7-03. |
| B1-11 | FIXED | Visitor catalogue card for QA Course B reads "1 class" and "1 PDF" (screenshot checked). |
| B1-03 | FIXED | Details tab: "Description (English)" and "Description (Bangla)" each appear once (screenshot checked). |
| B1-07 | FIXED | Price tab, Fixed dates: "Remove instalment" is clear of the calendar button on instalments 2 and 3 (screenshot checked). |
| B1-08 | FIXED | Price tab: the Discount (percent) box is the same height as the price box (screenshot checked). |
| B1-10 | FIXED | Teacher switches show their names ("QA Teacher One - account linked", "QA Teacher Two"); "Show as popular" has its text; the item dialog switches show their text ("This is a live class...", "This class or item is free"). |
| B8-01 | FIXED | Bangla catalogue intro now reads "কিছু ক্লাস বিনামূল্যে; বাকিগুলো কিনে নিন বা কিস্তিতে নিন।" (was "খোলা যায়"). |
| B8-04 | STILL BROKEN | Bangla record-payment dialog (student4): the calendar button ends at x 915, the dialog at x 907; the dialog scrolls sideways (scrollWidth 456, clientWidth 448). Same numbers as before. See block B8-04. |
| B8-07 | FIXED | Bangla teachers tab: the switches show the names "QA শিক্ষক এক - অ্যাকাউন্ট যুক্ত" and "QA শিক্ষক দুই" on screen. |
| B1-04 | FIXED (not in the list) | Checked because it sits in the same dialog as B1-05: the YouTube label focuses the link box. |

## Still broken (blocks)

### B1-01  Course cover still a relative file address (teacher photo fixed)
- Steps: 1. Open http://localhost:3000/courses as a visitor. 2. Look at the QA Course A card. Also open the course page, or Staff > Courses > QA Course A > Details (Cover picture).
- Expected: The course cover picture shows.
- Actual: The alt text "Cover of the QA Course A course" shows. GET http://localhost:3000/api/v1/public/lms/files/a5e6ed7c-7515-48fc-8b03-1000d27a43f1 -> 404 on port 3000 (the same path on port 8092 -> 200). The teacher photos now use the absolute address http://localhost:8092/api/v1/public/lms/files/... and load (QA Teacher One, Edit dialog OK).
- Evidence: shots\R-B3-01-catalogue-desktop-en.png, shots\R-B1-03-details-tab-desktop-en.png, shots\R-B3-14b-my-courses-desktop-en.png; fetch check: 4f3b037c 3000 -> 404, 8092 -> 200.
- Notes: The cover is still built as a relative LMS file address. The photos are built with the API base. Memory note: the web build must have an empty API base (an absolute URL logged admin out on 29 Oct), so check the production build before relying on the photo fix.

### B1-09  Refusal still names no option (message fixed)
- Steps: 1. Master opens QA Course A, Price and instalments. 2. How long access lasts: Until a fixed day, date 25/12/2026. 3. Read the red message. 4. Save.
- Expected: The message and the refusal name only "Two parts".
- Actual: The message reads "The last due date of these options falls after access ends: Two parts" (correct, Fixed dates no longer named). Save gives PUT .../draft 409 LMS_REFUSED courses.errors.optionPastAccess. The toast says "Some due dates fall after the access end. Change the schedule." and names no option. Nothing saved (staged f).
- Evidence: shots\R-B1-09d-message-access-25dec-desktop-en.png, shots\R-B1-09e-after-save-refused-desktop-en.png.

### B3-10  Locked class row does nothing for a student who is not enrolled
- Steps: 1. Sign in as student2 (enrolment revoked, not enrolled). 2. Open /courses/<QA Course A>. 3. Click the row QA Paid Class (lock icon).
- Expected: A buy prompt, or the class page with "This part opens when you buy the course".
- Actual: The page stays on the course page (URL unchanged), no prompt, no navigation. The Buy now button is in the price box only.
- Evidence: shots\R-B3-10b-locked-row-click-student2-desktop-en.png.
- Notes: student1 was not used: student1 is now enrolled (MANUAL, course A), so its click opens the class, which is correct.

### B4-02  Progress totals still 6 and 8 on one course
- Steps: 1. Sign in as student6 (QA Course A fully paid). 2. Open the course page, then My courses, then QA Paid Class.
- Expected: One total for the same course on every screen.
- Actual: Course card and My courses "0 of 6 done". Chapter heading "QA Chapter 1: 8 items, 0 done". Class header "2 of 6 · 0 of 8 done".
- Evidence: shots\R-B4-02-course-page-desktop-en.png, shots\R-B4-02-class-header-desktop-en.png.
- Notes: The card and class header change for the item index only; the done counts still differ (6 excludes the 2 exams, 8 includes them). Decision for the owner.

### B7-03  Announcements empty state still shows exam text
- Steps: 1. Sign in as student2. 2. Open /notices, press the Announcements tab (no announcements for this student).
- Expected: An empty state that fits announcements, without exam text or exam buttons.
- Actual: "No announcements yet. Notices about your exams and results will show here. Pick a door to get started." with the MCQ and Written buttons.
- Evidence: shots\R-B7-03-announcements-empty-desktop-en.png.

### B8-04  Bangla record-payment dialog: calendar button runs past the dialog edge
- Steps: 1. Sign in as master, language bn. 2. Open QA Course A > শিক্ষার্থী > তানভীর হাসান. 3. Click অফিসে পেমেন্ট নিন. Do not fill in or press নিন.
- Expected: The date field and its calendar button sit inside the dialog border.
- Actual: The calendar button ends at x 915, the dialog at x 907. The dialog scrolls sideways (scrollWidth 456, clientWidth 448).
- Evidence: shots\R-B8-04-record-dialog-bn-desktop-bn.png.

## Not run / caveats
- B6-07: no refund submitted (the save path is not checked). The dialog and the earlier row were judged.
- B7-05: the server refusal was not tested (a test write would be made if it were accepted); the question box is hidden for the locked student.
- B2-01, B2-02, B2-05 and other findings not in the list were not checked (except B1-04).
- Test writes made in cc_qa_lms: QA Paid Class moved and discarded; summary and reorder staged by System Admin and discarded; review QA B7 set to HIDDEN; office payment CR-2026-000009 (100, bKash) on student4's enrolment (B6-03). No gateway payment.
