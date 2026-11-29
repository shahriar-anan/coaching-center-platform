# Findings B7

### B7-01  Question box stops at 1000 characters silently, with no counter
- Severity: ux
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/learn/864d6a1d-ea1e-40b2-adc4-b1d0cf3db6ee · role student6 · desktop · en (Questions dialog)
- Steps: 1. Sign in as student6, open QA Free Class, press Questions. 2. Type 1001 characters in "Your question" (for example the same sentence repeated). 3. Look at the field and the text under it.
- Expected: Step 1 of B7: the long text is refused or cut at 1000 with a counter.
- Actual: The field stops at 1000 characters (maxlength 1000) without any message. No character counter is shown; the only line under the box is "You can ask 10 more questions today." The 1000-character text posts as is.
- Evidence: shotsB7-1a-question-typed-desktop-en.png; DB lms_questions body length 1000 (row 40c37a7e)
- Notes: The page has no counter in the code either (learn-page.tsx QaPanel, Textarea maxLength 1000).

### B7-02  Course notices sit under the Exams tab on the notices page, not under a course tab
- Severity: ux
- Where: http://localhost:3000/notices · role student6 · desktop · en
- Steps: 1. Sign in as student6, open Notifications (bell or left menu). 2. Read the All tab: three QA Course A notices (Your question was answered, Course payment received, Enrolled in a course). 3. Press the Results tab, then the Exams tab, then Announcements.
- Expected: Step 11: course notices shown with a clear tab; the note says which tab they sit under.
- Actual: The course notices appear under All and under Exams (the Exams tab badge counts them). Results shows only the empty message. Announcements is empty. A course notice is not under a Courses tab, so a student would look for them under Exams.
- Evidence: shotsB7-4b-notices-page-desktop-en.png, shotsB7-4d-notices-announcements-tab-desktop-en.png
- Notes: Ux only; not a wrong-access problem. The notice link (Open the course) does open QA Free Class.

### B7-03  Announcements tab on the notices page shows the exam empty text and exam buttons
- Severity: ux
- Where: http://localhost:3000/notices (Announcements tab) · role student6 · desktop · en
- Steps: 1. Sign in as student6 and open /notices. 2. Press the Announcements tab while it has no announcements.
- Expected: An empty state that fits announcements (for example "No announcements yet" with nothing about exams).
- Actual: It shows "No announcements yet." and then "Notices about your exams and results will show here. Pick a door to get started." with the MCQ and Written buttons. The same text shows on the Results tab.
- Evidence: shotsB7-4d-notices-announcements-tab-desktop-en.png
- Notes: The text is the shared empty state of the notices page (notices.ts: emptyBody).

### B7-04  Hidden question still shows to its own author, dimmed, with no label
- Severity: ux
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/learn/864d6a1d-ea1e-40b2-adc4-b1d0cf3db6ee · role student6 (author) · desktop · en
- Steps: 1. As Master Admin, open QA Course A, Questions tab, press Hide on "QA B7 short question after the delete." 2. As student6 (the author), open QA Free Class and press Questions.
- Expected: Step 5 of B7: students no longer see the hidden question.
- Actual: The author still sees the question (and the teacher's answer) in the list, faded (opacity only, no "hidden" text). Other students do not see it: student5 sees "No questions yet". The API /api/v1/me/lms/items/<free>/questions returns the question for student6 with hidden: true.
- Evidence: shotsB7-5b-student-after-hide-desktop-en.png; shotsB7-5c-student5-after-hide-desktop-en.png; shotsB7-5a-master-hidden-row-desktop-en.png; DB lms_questions hidden true
- Notes: May be intended (the code shows an author's hidden question faded), but the plan says students no longer see it and the author has no sign of why it is faded. Guess: LmsQuestionService list keeps q.student_id = me.

### B7-05  Locked student can post a question on a free class
- Severity: bug
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/learn/864d6a1d-ea1e-40b2-adc4-b1d0cf3db6ee · role student4 (locked) · desktop · en
- Steps: 1. As Master Admin, grant student4 QA Course A with a custom plan: 2,000 due 20/11/2026 and 2,500 due 20/12/2026 (done at 3:56, enrolment 6cbcf75a). 2. Sign in as student4. My courses shows QA Course A "Locked" with "Pay ৳2,000.00 to open it again." 3. Open QA Free Class, press Questions, type "QA B7 question from the locked student4.", press Send question.
- Expected: The plan (course-feature-plan.md, Q&A limits): "A locked student still reads Q&A, but cannot post until unlocked." The send is refused.
- Actual: The question is posted at once ("You can ask 9 more questions today"; the row shows "You · 30 November, 3:56 AM"). DB: lms_questions row for student4 created. On the locked paid class QA Paid Class there is no Questions button at all, so only free classes allow it.
- Evidence: shotsB7-6g-student4-locked-send-desktop-en.png; shotsB7-6e-student4-free-class-desktop-en.png; DB: 1 question for student 50000000-...0004; no network error
- Notes: Server: LmsQuestionService.ask refuses only when the item state is not OPEN (free items stay OPEN for a locked course), so the course lock is not checked. Guess at cause, not checked in code further. The test question was left in the database (not deleted, to avoid an extra write).

### B7-06  Approve and Hide on a course review fail with 400, so no review can be approved or hidden
- Severity: blocker
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (Reviews tab) · role master · desktop · en
- Steps: 1. As Master Admin, open QA Course A, Reviews tab. 2. On the waiting review by আরিফ হোসেন ("QA B7 review: good course, clear classes."), press Approve. 3. Then press Hide on the same review (second try).
- Expected: Approve sets the review to Approved and the public page follows; Hide sets it to Hidden (plan step 8).
- Actual: Both buttons fail. The request is POST /api/v1/staff/lms/reviews/b3311388-b010-4037-9e21-8e51f146e45a/moderate with body {"id":"…","status":"APPROVED"} (or "HIDDEN") and no "featured" field; the answer is 400 MALFORMED_REQUEST "Request body is malformed.". The page shows the toast "Something went wrong. Try again." The review stays Waiting (DB status PENDING, featured false). The feature switch only shows on approved reviews, so Featured cannot be tested.
- Evidence: network: POST http://localhost:8092/api/v1/staff/lms/reviews/b3311388-b010-4037-9e21-8e51f146e45a/moderate -> 400 {"code":"MALFORMED_REQUEST"}; shotsB7-8d-master-hide-refused-desktop-en.png; DB lms_reviews b3311388 status PENDING
- Notes: Cause (checked in code): LmsReviewController.ModerateBody is (String status, boolean featured), a primitive; the web client (course-reviews staff ReviewsTab act()) sends featured only for the Featured switch, so Approve and Hide omit it. Guess at the fix is for the orchestrator; not changed.

### B7-07  Bangla label of "Mark this tab as read" reads as a past-tense statement
- Severity: ux
- Where: http://localhost:3000/notices · role student6 · desktop · bn (button at the top right of the notices list)
- Steps: 1. Sign in as student6 with the language set to bn (বাং). 2. Open the notices page (bell or Notifications).
- Expected: A button label that says what it does in Bangla (step 11: readable Bangla copy).
- Actual: The button reads "এই ট্যাবের সব পড়া হয়েছে" (roughly: "all of this tab has been read"). It is a statement, not an action, so a student may not know it marks the notices as read.
- Evidence: shotsB7-11-bn-notices-all-desktop-bn.png
- Notes: The English is "Mark this tab as read". The Bangla confirmation toast is not checked. Wording only; a native reader should choose the final text.
