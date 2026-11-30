# Findings B5

### B5-01  Locked notice shows the literal text {amount} instead of the amount owed
- Severity: bug
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (course page) and http://localhost:3000/my-courses · role student3 · desktop · en
- Steps: 1. Sign in as student3 (student3@example.com). 2. Using bc.sql (B5 step 2 state): lms_instalments seq 2 of enrolment 9453c3e5-c500-46d6-a101-a2d730d4ac85 has due_on 2026-11-26 (4 days before today), so the course is locked. 3. Open My courses, then the QA Course A course page at full width.
- Expected: The red notice tells the student how much to pay, for example 'Pay ৳1,350.00 and they open again at once.' (same amount as the 'Pay next instalment' button).
- Actual: The notice reads 'The paid classes and exams are locked because an instalment is owed. Pay {amount} and they open again at once.' on both pages. The amount is missing and the braces show. The 'Locked for an unpaid instalment. Pay ৳1,350.00 to open it again.' line above it does show the amount.
- Evidence: shot B5-2-course-page-desktop-en.png, B5-2-my-courses-desktop-en.png; console: none; network: none; API GET /api/v1/lms/courses/f40ed0a0-... enrolment status LOCKED, due 1350
- Notes: Guess (not checked in code): the notice text is a message with an {amount} placeholder that is not filled in on this screen. Check the Bangla text too in stage B8.

### B5-02  Course card shows PDF twice in the item list ('PDF · PDF')
- Severity: ux
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (course page, Classes and exams list) and the QA Notes item page · role student3 · desktop · en
- Steps: 1. Sign in as student3. 2. Open QA Course A, Classes and exams tab, Chapter 1. 3. Read the line under QA Notes.
- Expected: One type label, for example 'PDF' or 'Material · PDF' (the type once).
- Actual: The line under QA Notes reads 'PDF · PDF'. On the item page the header reads 'PDF' only.
- Evidence: shot B5-2-course-page-desktop-en.png (QA Notes row); DB lms_items kind MATERIAL for c6bf5894-a62c-4260-8786-6b2541bff1b3
- Notes: Only seen in the course list; no effect on access.

### B5-03  Staff enrolment page answers 'Page not found' (404) for every course enrolment
- Severity: blocker
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/students/9453c3e5-c500-46d6-a101-a2d730d4ac85 (student3) · role master · desktop · en
- Steps: 1. Sign in as master (Master Admin). 2. Open http://localhost:3000/staff/students/50000000-0000-4000-8000-000000000003 (করিম উদ্দিন), click 'Open enrolment' on the QA Course A row (status Locked). 3. Or: open http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308, Students tab, click করিম উদ্দিন.
- Expected: The enrolment page for student3 opens (instalments, Record payment with a reference field, Extend access by 30 days).
- Actual: The page shows 'Page not found — The address may be wrong, or the page has been moved. Back to home'. The same 404 for another enrolment (a1ba573c-f594-4971-a990-33e774ea43e5, নাসরিন সুলতানা). Nothing on the page can be used, so payments and access extension cannot be done from it.
- Evidence: shot B5-3-staff-enrolment3-clicked-desktop-en.png, B5-3-staff-enrolment3-desktop-en.png; console: "Failed to load resource: the server responded with a status of 404 (Not Found)"; network: GET /staff/courses/f40ed0a0-.../students/9453c3e5-... (and ?_rsc=...) -> 404 (the 404 HTML is in Bangla, lang=bn). The route file exists: web/src/app/(staff)/staff/courses/[id]/students/[enrolmentId]/page.tsx (committed d02c616b, 25 Nov 2026). No other staff course sub-route is affected in this check.
- Notes: Guess, not checked: a stale dev build (web/.next/dev) that does not know this route. The orchestrator's memory note says a dev 404 on an existing route is fixed by deleting web/.next/dev. Not done here: deleting in the repo and restarting the server are outside this stage. Blocks B5 steps 3, 4 and 6 and the step 3 check of the reference rule.

### B5-04  Access-ended part still offers 'Pay the instalment' and the course offers 'Buy again'
- Severity: ux
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/learn/3b5150a0-de1a-4002-8a18-353758f02a0b (QA Paid Class) and the course page · role student3 · desktop · en
- Steps: 1. Sign in as student3 with lms_enrolments.access_ends_at of 9453c3e5 set to 2026-11-29 00:00 +06 (B5 step 5). 2. Open QA Course A, then QA Paid Class (or QA Notes, or QA Written Live Test 2). 3. Read the lock panel; on the course page read the instalment card.
- Expected: Per the step: a clear message that access has ended. Whether the student should still be offered a payment after access has ended is a product decision, not checked here.
- Actual: The part shows 'Access has ended. This part can no longer be opened. Your earlier exam results stay as they were.' with a 'Pay the instalment' button. The course card shows 'Access ended on 29 November 2026.' with an instalment table ('Owed' 1,350) and a 'Buy again' button, and no pay-instalment button.
- Evidence: shot B5-5-paid-class-desktop-en.png, B5-5-course-page-desktop-en.png; console: only the known 404 for the cover photo; API GET /api/v1/lms/courses/f40ed0a0-... status ENDED, accessEndsAt 2026-11-28T18:00Z
- Notes: Ask for a decision: paying 1,350 after access ended, does it reopen access? Not tested (no payment in this stage).

## Orchestrator
- **B5-03: not a bug.** Stale route cache of the Next development server (seen before on 15 Nov). After deleting `web/.next/dev` and restarting the web, the enrolment page answers 200. The route is in the production build. Steps 3, 4 and 6 are run again.

### B5-05  Access date shown one day after the 'New last day' chosen in Extend access
- Severity: bug
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/students/9453c3e5-c500-46d6-a101-a2d730d4ac85 (Access in the header) and http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (Access until) · role master, then student3 · desktop · en
- Steps: 1. Sign in as Master Admin. Open QA Course A, Students, Karim (student3), enrolment page. 2. Click Extend access, type 30/12/2026 in New last day, click Extend access. 3. Read Access in the header of the enrolment page. 4. Sign in as student3 (full page load), open QA Course A and read the card under Fully paid.
- Expected: The date shown is the last day chosen: 30 December 2026 (the page and the student card agree with the dialog).
- Actual: Master page header: Access 31 December. Student card and My courses: 'Access until 31 December 2026.' The access itself is right: the stored end is 31 Dec 2026 00:00 Dhaka, which is the end of 30 December, and the grants follow it.
- Evidence: shots B5-6-extend-dialog-30dec-desktop-en.png, B5-6-staff-enrolment-after-extend-desktop-en.png, B5-6-course-after-extend-desktop-en.png; sql: select access_ends_at from lms_enrolments where id=9453c3e5... -> 2026-12-31 00:00:00 +06; api: POST /api/v1/staff/lms/enrolments/9453c3e5-.../extend -> 204; code: LmsOfficeService.extend uses LmsStanding.endOfDhakaDay(endsOn) = the next day at 00:00
- Notes: Guess, not checked in code: the screens print the stored instant's Dhaka date, not the last day (the end is exclusive). The same rule explains the earlier 'Access 30 November 2027' for the seeded 2027-11-30 00:00 value. Fix either the display (show the day before) or the wording. The owner decides.

### B5-06  Extend access with the date left empty is enabled and means no end date
- Severity: ux
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/students/9453c3e5-c500-46d6-a101-a2d730d4ac85 · Extend access dialog · role master · desktop · en
- Steps: 1. Sign in as Master Admin, open the enrolment page of a student with access ended. 2. Click Extend access. Leave the New last day field empty. 3. Read the dialog and the Extend access button.
- Expected: A single click cannot give unlimited access by mistake: the button waits for a date, or the choice is said plainly in the dialog.
- Actual: The button Extend access is enabled with the date empty. The only words are 'Leave empty for no end date.' Clicking it would set no end date (not clicked). The screen has no 'plus 30 days' choice, so a staff member has to work out the date.
- Evidence: shot B5-6-extend-dialog-before-desktop-en.png; code: web/src/components/lms/staff/enrolment-page.tsx, EnrolmentActionDialog: valid is true for extend, so confirmDisabled is never set
- Notes: The step asked for 30 days from today; it was done with the date 30/12/2026. Whether an empty date should be allowed is a product decision.

### B5-07  Reference hint does not say that only English letters, numbers and symbols are allowed
- Severity: ux
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/students/9453c3e5-c500-46d6-a101-a2d730d4ac85 · Record an office payment dialog, Reference field · role master · desktop · en
- Steps: 1. Sign in as Master Admin, open the enrolment page with an amount owed. 2. Click Record an office payment. Read the Reference field and its hint. 3. Type a Bangla word in Reference.
- Expected: The field says what it needs before the user types, including English letters, numbers or symbols only, up to 100 characters.
- Actual: Before typing, the hint says only 'Transaction number, bank reference or receipt number.'. The English-only rule appears after a Bangla letter is typed: 'Enter a reference: English letters, numbers or symbols only, up to 100 characters.' Record stays off, as it should.
- Evidence: shots B5-3-record-dialog-empty-reference-desktop-en.png, B5-3-record-dialog-bangla-reference-desktop-en.png
- Notes: A refusal with a readable message, so ux, not a bug. Staff who type a Bangla receipt number will meet the message only after typing it.
