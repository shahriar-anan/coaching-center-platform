# Findings B1

### B1-01  Teacher photo is a broken image in the teacher dialog (photo URL is relative to the web origin)
- Severity: bug
- Where: http://localhost:3000/staff/courses/instructors · role master · desktop · en (Edit teacher dialog of QA Teacher One)
- Steps: 1. Sign in as master (Master Admin) and open /staff/courses/instructors. 2. Click New teacher. Fill Name (English) QA Teacher One, Name (Bangla) QA শিক্ষক এক, the two profiles. 3. Choose photo.png under Photo (Choose an image). Wait for Remove picture to appear. 4. Choose the account শিক্ষক এক under Teacher's login account and click Save. Click Edit on QA Teacher One and look at the photo area.
- Expected: The saved photo shows as a picture in the Photo area of the dialog (the small round image beside Remove picture).
- Actual: The photo area shows a broken-image icon, not the picture. The browser requests http://localhost:3000/api/v1/public/lms/files/4f3b037c-465f-4b3a-aff2-228f11837f3a and gets 404 (text/html). The same file from the API at http://localhost:8092/api/v1/public/lms/files/4f3b037c-465f-4b3a-aff2-228f11837f3a returns 200 image/jpeg. The database holds photo_stored_name = 4f3b037c-465f-4b3a-aff2-228f11837f3a.
- Evidence: shotsB1-3-teacher-one-reopened-desktop-en.png; network: GET http://localhost:3000/api/v1/public/lms/files/4f3b037c-465f-4b3a-aff2-228f11837f3a -> 404 Not Found; sql: select photo_stored_name from lms_instructors where name_en = 'QA Teacher One' -> 4f3b037c-465f-4b3a-aff2-228f11837f3a
- Notes: The API returns the photo URL as a relative path (/api/v1/public/lms/files/...), and the web dev server has no rewrite for /api (web/next.config.ts has only one redirect), so the request stays on port 3000. Guess: the web build needs the API base prepended to LMS file URLs, or production routes /api to the API so it would not show there. Not checked on production; the orchestrator should judge whether it is dev-only. The same 404 appears on the dialog's first open after the upload.

### B1-02  Console error "Refused to get unsafe header "Date"" when a photo is uploaded
- Severity: bug
- Where: http://localhost:3000/staff/courses/instructors · role master · desktop · en (New teacher, photo upload)
- Steps: 1. Sign in as master and open /staff/courses/instructors with the browser console watched. 2. Click New teacher, then choose photo.png under Photo. 3. Wait for the upload to finish (Remove picture appears).
- Expected: No console error. (The upload finishes and the picture is kept.)
- Actual: Console error: "Refused to get unsafe header "Date"". The upload finished and the photo was kept (photo_stored_name set in the database).
- Evidence: console: "Refused to get unsafe header "Date""; source line web/src/lib/api/client.ts:279 (xhr.getResponseHeader("Date") in the upload's onload). The same run also logged the 404 in the finding above.
- Notes: Most likely cause (a guess): the upload reads the Date header of a cross-origin XHR (web port 3000 to API port 8092), which the browser refuses to expose. It may not show on production if the page and API share an origin there. Not checked on production.

### B1-03  Description label appears twice in the Details tab (English and Bangla)
- Severity: ux
- Where: http://localhost:3000/staff/courses/<id> (QA Course A) · role master · desktop · en · Details tab, Description (English) and Description (Bangla)
- Steps: 1. Sign in as master, open a course (QA Course A) and stay on the Details tab. 2. Scroll to the Description (English) block, then the Description (Bangla) block.
- Expected: Each description has one label above its editor.
- Actual: Each description shows its label twice in a row, both in bold: "Description (English)" then "Description (English)" above the toolbar; the same for Description (Bangla).
- Evidence: shotsB1-5-details-reloaded-desktop-en.png (full page, the two description blocks near the bottom)
- Notes: Seen in the screenshot only. The label comes from the field wrapper and again from the rich text editor (RichTextEditor label prop, web/src/components/lms/staff/details-tab.tsx passes the same text twice). Guess at the cause, not checked in code.

### B1-04  YouTube link label is not linked to its input in the class dialog
- Severity: ux
- Where: http://localhost:3000/staff/courses/<id> (QA Course A) · role master · desktop · en · Classes and exams tab, Add Class, dialog New Class
- Steps: 1. Sign in as master, open QA Course A, open Classes and exams. 2. Click New section, then Add Class. 3. Look at the YouTube link (unlisted) field; click its label.
- Expected: The label names the input, so clicking the label puts the cursor in the link box, and a screen reader reads the field as YouTube link (unlisted).
- Actual: The label's for attribute points to a wrapper div (id f-…), not to the input; the input has no id and no accessible name. Clicking the label does not focus the box. The box still works with the mouse.
- Evidence: shotsB1-6-class-link-checked-desktop-en.png; DOM check (debug script): label for="f-_r_16_" -> DIV, input[inputmode=url] has no id
- Notes: The field is built with Field wrapping a div (components/lms/staff/item-dialog.tsx, the YouTube link section): the id goes to the div, not the input. Other Field uses in this dialog do not have this problem. Guess at the cause, not checked by a fix.

### B1-05  Missing YouTube video is refused with the raw key "courses.staff.youtubeReason.undefined" instead of a message
- Severity: bug
- Where: http://localhost:3000/staff/courses/<id> (QA Course A) · role master · desktop · en · Classes and exams tab, Add Class, dialog New Class
- Steps: 1. Sign in as master, open QA Course A, open Classes and exams. 2. Click Add Class. In YouTube link (unlisted) type https://youtu.be/xxxxxxxxxxx. 3. Click Check link and read the message under the link box.
- Expected: A readable message under the link box, such as the video was not found or is private (the text in courses.staff.youtubeReason.NOT_FOUND: "The video was not found, or it is private."). Save item stays disabled.
- Actual: The message under the link box is the raw key: "courses.staff.youtubeReason.undefined". Save item stays disabled (so nothing is saved). The same link with example.com gives the right text "This is not a YouTube video link.".
- Evidence: shotsB1-7-missing-link-desktop-en.png; API: GET http://localhost:8092/api/v1/staff/lms/youtube?url=https://youtu.be/xxxxxxxxxxx -> 200 {"ok":false,"videoId":"xxxxxxxxxxx"} (no reason field); the same call for https://example.com/x -> 200 {"ok":false,"reason":"NOT_A_LINK"}
- Notes: The web reads check.reason to pick the message (components/lms/staff/item-dialog.tsx). The API sends no reason for a video that is not found, so the key is built from undefined. Guess at the fix (not made by me): the API should send reason NOT_FOUND (or the web should fall back to a readable message). The item dialog also reports nothing else about this video.

### B1-06  No way to move an item to another section (the item dialog and item row have no section control)
- Severity: blocker
- Where: http://localhost:3000/staff/courses/<id> (QA Course A) · role master · desktop · en · Classes and exams tab
- Steps: 1. Sign in as master, open QA Course A, open Classes and exams. There are two sections: QA Chapter 1 (with items) and QA Chapter 2 (empty). 2. Look at an item row in QA Chapter 1 (for example QA Paid Class): the buttons are Move up, Move down, Edit and Remove. Click Edit on QA Paid Class. 3. Look for a way to put the item into QA Chapter 2 (a section choice, a move button, a drag handle).
- Expected: A way to move an item between sections (plan step 11: move an item between sections, then up and down).
- Actual: There is none. The item row has only Move up, Move down, Edit and Remove. The Edit item dialog has these fields only: YouTube link (unlisted), Length (minutes), Title (English), Title (Bangla), Opens at, Teacher's notes (English) and (Bangla): no section select (0 select elements). Up and down within a section work and are kept after save and reload.
- Evidence: shotsB1-11-edit-item-fields-desktop-en.png, shotsB1-11-two-sections-desktop-en.png; DOM: Edit item dialog labels listed above, selects 0; source: web/src/components/lms/staff/content-tab.tsx (saveItem keeps the section id it was opened in) and item-dialog.tsx (no section field)
- Notes: Judgement: the plan's Do asks for it, its Expected does not. Severity blocker follows the plan's rule (a step that cannot be done). I did not move an item by removing and adding it again, because that would work around the step. The orchestrator should decide whether the feature is in scope.

### B1-07  "Remove instalment" text overlapped by the calendar button on fixed-date instalments
- Severity: bug
- Where: http://localhost:3000/staff/courses/<id> (QA Course A) · role master · desktop · en · Price and instalments tab, option "Fixed dates", instalments 2 and 3
- Steps: 1. Sign in as master, open QA Course A, open Price and instalments. 2. In the option "Fixed dates" set Instalment 2 and Instalment 3 to "On a fixed date" (a Date box and a calendar button appear). 3. Look at the right end of the Instalment 2 and Instalment 3 rows.
- Expected: "Remove instalment" is readable and can be clicked without another control on top of it.
- Actual: The calendar button sits on top of the "Remove instalment" text on both rows, so the text is cut and partly hidden (it reads as "emove instalment" under the icon). The text is still there and the button is clickable, but the overlap cannot be read.
- Evidence: shotsB1-12-pricing-reloaded-desktop-en.png (Fixed dates, Instalment 2 and 3 rows)
- Notes: Seen at 1366 px width. Layout guess: the When/Date grid row has no room for the Remove button next to the calendar button. Phone width not checked here (stage B8).

### B1-08  Discount percent box is far taller than the fields beside it
- Severity: ux
- Where: http://localhost:3000/staff/courses/<id> (QA Course A) · role master · desktop · en · Price and instalments tab, Discount (percent)
- Steps: 1. Sign in as master, open QA Course A, open Price and instalments. 2. Look at the Discount (percent) box next to Course price and Days before a lock.
- Expected: The discount box is the same height as the other number boxes in the row.
- Actual: The discount box is about three times as tall as the price box beside it (the number 10 sits at the top of a large box with the hint below). It looks like a text area.
- Evidence: shotsB1-12-pricing-reloaded-desktop-en.png (top block)
- Notes: Seen in the screenshot only. The box is a NumberInput in a Field row; the cause is not checked in code.

### B1-09  Access end refused naming "Fixed dates", whose last due date (20 Dec) is before the access end (25 Dec)
- Severity: bug
- Where: http://localhost:3000/staff/courses/<id> (QA Course A) · role master · desktop · en · Price and instalments tab, How long access lasts
- Steps: 1. Sign in as master, open QA Course A (with options Two parts: 2500 + 2500 at 30 days; Fixed dates: 2000 today, 1500 on 15 Nov 2026, 1500 on 20 Dec 2026), open Price and instalments. 2. In How long access lasts choose Until a fixed day and type 25/12/2026 in the date box. 3. Read the red message above the instalment options, then click Save.
- Expected: The message and the refusal name only the option whose last due date falls after the access end: Two parts (last due 30 Dec). Fixed dates (last due 20 Dec) is fine.
- Actual: The red message reads: "The last due date of these options falls after access ends: Two parts, Fixed dates". Save is refused: PUT /api/v1/staff/lms/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/draft -> 409 {"code":"LMS_REFUSED","message":"courses.errors.optionPastAccess"}; the screen shows "Some due dates fall after the access end. Change the schedule." (it does not name an option). The draft was not saved (DB access stayed DAYS 365).
- Evidence: shotsB1-13-access-before-date-breaks-desktop-en.png, shotsB1-13-after-save-refused-desktop-en.png; network: PUT http://localhost:8092/api/v1/staff/lms/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/draft -> 409 {"code":"LMS_REFUSED","message":"courses.errors.optionPastAccess"}; sql: option Fixed dates parts = [{seq 1, amount 2000, dueDays 30}, {seq 2, amount 1500, dueDate 2026-11-15}, {seq 3, amount 1500, dueDate 2026-12-20}]
- Notes: Likely cause (a guess from web/src/lib/api/lms/money.ts, optionsPastAccess): it checks every part, including part 1 (charged today), using its stored dueDays 30, so the first part of Fixed dates is read as due 30 Dec, after 25 Dec. The API applies the same rule (409). Not verified by a code change. The server refusal also does not name the option, while the on-screen message does.

### B1-10  Course switches show no visible label: the teacher names and Show as popular, Free, Live and Downloadable are bare toggles
- Severity: bug
- Where: http://localhost:3000/staff/courses/<id> (QA Course A) · role master · desktop · en · Teachers and routine tab (teacher switches); Details tab (Show as popular); Classes and exams, item dialog (free, live, downloadable)
- Steps: 1. Sign in as master, open QA Course A, open Teachers and routine. 2. Look at the two teacher switches under Teachers (QA Teacher One and QA Teacher Two). 3. Open Details and look at the Show as popular switch; open Classes and exams, Add Class, and look at the live and free switches.
- Expected: Each switch shows its name beside it (for example QA Teacher One · account linked, Show as popular, This class or item is free), so a person can tell which one they are turning on.
- Actual: Only a round toggle is shown, with no words beside it. The name is only read aloud to screen readers (aria-label). The hint text under the switch is visible, but not what it switches.
- Evidence: shotsB1-14-teachers-routine-reloaded-desktop-en.png (two toggles, no names); shotsB1-5-details-reloaded-desktop-en.png (Show as popular toggle with no text); shotsB1-8-list-after-reload-desktop-en.png is not affected
- Notes: Cause: web/src/components/ui/switch.tsx writes the label on screen only when showLabel is set (its own comment says so). No course screen passes showLabel: grep finds none under web/src/components/lms (details-tab.tsx, item-dialog.tsx, people-tab.tsx; community-tabs.tsx feature switch too). The same applies to the review feature switch in community-tabs.tsx (step B7 will see it).

### B1-11  Course card says "1 classes" and "1 PDFs" (no singular form)
- Severity: ux
- Where: http://localhost:3000/courses · role visitor · desktop · en · card of QA Course B
- Steps: 1. Open /courses as a visitor (no sign in). 2. Look at the counts on the QA Course B card.
- Expected: "1 class" and "1 PDF" for one item; plural only for more.
- Actual: The card shows "1 classes" and "1 PDFs". QA Course A shows "5 classes" and "2 PDFs", so the plural is always used.
- Evidence: shotsB1-16-visitor-catalogue-desktop-en.png (QA Course B card)
- Notes: Seen on the screen only. The same wording may come up in other places that count items (for example the course page); not checked.
