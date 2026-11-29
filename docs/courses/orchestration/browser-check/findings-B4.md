# Findings B4

### B4-01  Exam page shows the raw translation key common.purchase.shared.via.COURSE for an exam opened through a course
- Severity: bug
- Where: http://localhost:3000/exam/5ee192ab-721e-4a2e-a892-cff4cc6ad377 · role student6 · desktop · en
- Steps: 1. Sign in as student6 (course QA Course A is bought, see B4 step 3). 2. Open http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308, click QA Written Live Test 2 (Exam · Written), then Open the exam. 3. Read the green badge at the top of the exam card (next to Written and Time over).
- Expected: The badge reads "You have access · <the course name or a word for 'via a course'>" in the words of the other access labels (for example "This exam", "Package", "Free").
- Actual: The badge reads "You have access · common.purchase.shared.via.COURSE" (the key itself, not a word).
- Evidence: shots\B4-5-exam-opened-desktop-en.png (badge at top left of the card); page text: "You have access · common.purchase.shared.via.COURSE"
- Notes: Probable cause (read only, not checked in the running app): web/src/components/ui/purchase/access-badge.tsx line 12 builds the key from the grant source, t(`common.purchase.shared.via.${via}`); web/src/i18n/messages/en/common.ts (purchase.shared.via, around line 325) lists MODULE, FREE, BUNDLE, EXAM, ROSTER, MANUAL and has no COURSE. Bangla file not checked; check at B8.

### B4-02  Course progress shows 6 items on the course page and My courses but 8 on the class pages of the same course
- Severity: bug
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 and /my-courses · role student6 · desktop · en
- Steps: 1. Sign in as student6 with QA Course A bought in full (B4 step 3). 2. Open the QA Course A page: the chapter reads "QA Chapter 1 - 8 items, 0 done" and the progress card on the right reads "0 of 6 done 0%". 3. Open My courses: the card reads "0 of 6 done". 4. Click QA Paid Class: the header reads "2 of 8 · 0 of 8 done".
- Expected: One total for the same course on every screen.
- Actual: The card and My courses use 6 (5 classes and 1 PDF; the 2 exams are left out). The chapter heading and the class header use 8 (the 2 exams are counted). API enrolment progress: {"done":0,"total":6}.
- Evidence: shots\B4-4-course-page-after-buy-desktop-en.png ("0 of 6 done" and "8 items, 0 done"); shots\B4-4-item-paid-desktop-en.png ("2 of 8 · 0 of 8 done"); shots\B4-4-my-courses-desktop-en.png; API GET /api/v1/lms/courses/{courseA}: enrolment.progress {"done":0,"total":6}
- Notes: It may be intended that exams do not count towards progress, but then the chapter and class headers should not count them either. Same question for course B (2 items there). A guess only: the card total leaves out exams, the header counts all items.

### B4-03  Payment history totals show 0 paid while a paid course payment of 4,500 is listed on the same page
- Severity: bug
- Where: http://localhost:3000/account/payments · role student6 · desktop · en
- Steps: 1. Sign in as student6 (QA Course A bought in full, B4 step 3). 2. Open Account > Payment history (/account/payments). 3. Read the three figures at the top, then the Course payments card under them.
- Expected: Total paid is 4,500.00 (or the summary says it covers exam orders only, with a label that says so); paid orders 1.
- Actual: Total paid ৳0.00, Paid orders 0, Awaiting payment 0. The Course payments card below shows "QA Course A - 30 November 2026 · CR-2026-000001 - ৳4,500.00 - Open the receipt".
- Evidence: shots\B4-6-account-payments-desktop-en.png; the summary is useMyOrderSummary in web/src/app/(site)/account/payments/page.tsx (line 282)
- Notes: Guess only, not traced: the summary may count exam orders (the 'No payments yet' box below is exam-only). Either way the top figures sit above a ৳4,500 paid course payment and read as the whole history.

### B4-04  Course receipt PDF has an empty BILLED TO block and names no student (Bangla-only name)
- Severity: ux
- Where: Receipt CR-2026-000001 opened from /account/payments (GET /api/v1/me/lms/payments/928a8bf9-49b5-47fd-acf8-1b64df423519/receipt.pdf) · role student6 · desktop · en
- Steps: 1. Sign in as student6 (profile name is Bangla only: আরিফ হোসেন). 2. Open /account/payments, click Open the receipt on the QA Course A row. 3. Read the PDF under BILLED TO.
- Expected: The student's name under BILLED TO, or a clear line for the student.
- Actual: The BILLED TO label has nothing under it. The receipt has no student name, phone or email anywhere.
- Evidence: notes\receipt-b4-student6.pdf (text: "BILLED TO" then the table); code: api/src/main/java/com/coachingcenter/api/lms/money/LmsReceiptPdf.java billedTo() prints the Latin name only (nameText), so a Bangla-only name prints nothing
- Notes: Probably by design (the offline receipt also prints the Latin name only). Filed so the owner decides: an empty label looks broken. Check the exam receipt for the same effect at B6.

### B4-05  Exam opened through a course still shows its own price (৳500.00) and a price box as if it were for sale
- Severity: ux
- Where: http://localhost:3000/exam/5ee192ab-721e-4a2e-a892-cff4cc6ad377 · role student6 · desktop · en
- Steps: 1. Sign in as student6 (QA Course A bought in full, B4 step 3). 2. Open http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308, click QA Written Live Test 2, then Open the exam. 3. Read the right-hand card.
- Expected: For a student who has the exam through the course, the card says the exam is included in the course (no price), or the price is shown as covered.
- Actual: The card shows PRICE ৳500.00, Access until 30 November 2027, Start the paper, Reviews and Copy link. The green badge above it says "You have access" (see B4-01 for its text).
- Evidence: shots\B4-5-exam-opened-desktop-en.png
- Notes: A judgement call for the owner; the access is correct (grant rows in live_exam_grants, source COURSE). Same question for the bought-on-its-own exam at B6.
