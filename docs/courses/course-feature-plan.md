# Online courses: plan

Written 25 Nov 2026 for Shahriar, and for any session that builds it. Decisions came from two rounds of questions on 25 Nov
(section 1). **Status 29 Nov:** stage U and API stages 0 to 6 are built and merged on `lms/integration` (not live, not pushed);
integration, stage 7 and the release remain. Current state and next steps: `orchestration/ORCHESTRATOR-STATUS.md`.

## 0a. Review of 25 Nov (what changed in this plan)

Shahriar asked for a review of the whole plan and for the UI to come first. Changes:

1. **UI first (new stage U, section 14).** Every student and staff screen is built against sample data in the browser, using the
   same URLs and types the API will serve, so the screens can be clicked through before any API work. Each later stage swaps one
   area from sample data to the real API without redrawing the page.
2. **The old admin pages must go before the new `/courses` page exists:** `(admin)/courses` and a new `(site)/courses` would
   both claim `/courses`. Stage U removes the old `(admin)` web pages and their old tests; the old API code still goes in stage 0.
3. **No quality picker in the player.** YouTube no longer lets a site choose the quality; it picks it itself. Speed still works.
4. **Full screen on iPhone.** iPhone Safari cannot put a page element in full screen, so the player fills the window instead (with
   a "turn your phone" hint), keeping the covers and watermark strip.
5. **YouTube channel settings:** embedding allowed and the channel **not monetised**, or ads would show and could be clicked
   through to YouTube. The link check on save fails a video whose embedding is off.
6. **Exam access follows the lock without a day's delay:** the course lock flips at Dhaka midnight, so the job that revokes and
   restores the course's exam grants runs at 00:05 Dhaka, and also at once after every payment, void and refund.
7. **Instalment edge rules** (section 7): fixed dates already past at purchase, the last due date against the access end, open
   orders, overpayment.
8. **Archive and delete rules** (section 9), **Q&A limits** (section 10), **link previews** for sharing course pages on Facebook,
   **courses in staff quick search**, and a **per-class watch report** for staff (section 11).
9. Watched time counts each second once, so skipping to the end does not mark a class done.

## 0. Build log

| Date | Stage | Commit | Note |
|---|---|---|---|
| 25 Nov | U (UI on sample data) | none yet (uncommitted, demo/client-review) | Built: sample store (`lib/api/lms/preview/`), API contract types (`lib/api/lms/types.ts`), student catalogue, course page, checkout and result, learn page with the player, My courses, `/exams` door, dashboard Study doors, staff list, editor (Details, Classes and exams, Pricing, Teachers and routine, Students, Q&A, Reviews, Announcements, Changes), enrolment page, grant page, categories, instructors. Removed the old `(admin)` pages, orphan components and their tests. Switches: `NEXT_PUBLIC_LMS_PREVIEW=1` (dev only, release refuses it), `NEXT_PUBLIC_COURSES` (release: `COURSES=1` in `release-build.sh`, default 0; course routes 404 while off). Typecheck clean (apart from stale `.next/types`). Dev server answered 200 on every new route (port 3100). Not done in U: browser click-through (Shahriar's gate), course cover upload, enrol-page link, quick search, Finance and Payment records rows, student-page Courses section (stage 5). Tests not run (no test runs until asked). |
| 25 Nov | U committed; orchestration | `d02c616` | Stage U and the orchestration plan committed; `lms/integration` made from it. |
| 25 Nov | 0 and foundation (agent F) | `a18f8723` | Old course code out, V108, `lms` package, switch, permissions. Gate 1 passed. |
| 25-28 Nov | 1 to 6 (agents S, P, M, C, W) | `ca85a29d` | All merged. V111 (money), V112 (notices). Gate 2: API 1516 of 1523 pass; 2 test classes to fix; web side not run. |
| 29 Nov | Halt review | | Live moved to Flyway 107.2 (accounting) on a new box. Phase 3 reordered: merge `demo/client-review` first. Gaps G1 to G7 open. |

## 1. Decisions

| # | Decision |
|---|---|
| D1 | A course is its own product. It is not an offline batch, and a batch admission does not unlock a course by itself. The Master Admin can grant a course by hand, to one student or to a whole offline batch at once. |
| D2 | A course has sections (chapters). A section holds ordered items of three kinds: **Class** (a YouTube video), **Exam** (an existing exam or package, unchanged) and **Material** (a PDF). |
| D3 | Freemium: each item is free or paid. Paid items unlock with full payment or while the student's instalments are up to date. Free items need a signed-in student; the syllabus is public. |
| D4 | An exam is made free **by the course** ("free in this course"). The exam's own free flag, price and access days stay as they are, and the exam can still be sold on its own. |
| D5 | Price, discount (percent and end date, as for exams), and one or more **instalment options** set on the course by the Master Admin. The Master Admin can also make a custom plan for one student. Exam packages keep their current hand-made plans; course instalments do not touch them. |
| D6 | Instalment due dates are either counted in days from purchase or fixed calendar dates, chosen per option. The instalment total may be higher than the full price. A discount applies to the full price and to every instalment part while it lasts, and is fixed at purchase. No coupon codes. |
| D7 | Reminders 3 days before and on the due day. Access **locks automatically** when an instalment is unpaid after the grace days (default 3, set per course). Paying online (SSLCommerz) unlocks at once. A payment at the office, recorded by a System Admin or the Master Admin, also unlocks at once; a System Admin's entry is flagged for the Master Admin to review. The student may pay everything left at any time. |
| D8 | A lock hides paid classes, materials and exams. Free items, progress, Q&A history and the results of exams already taken stay visible. |
| D9 | Access length is set per course: no end, until a fixed date, or N days from enrolment. The Master Admin can extend one student's access. Exams the course gave end on the same date; their results stay readable. |
| D10 | Editing works as for exams (NR-01 E31, E32): a published course keeps its live version; System Admin and Master Admin edits are staged; only the Master Admin publishes, after a change list. One staged revision covers the whole course, sections and items included. |
| D11 | Classes follow the routine. An item may have an "available from" date and time; after the Master Admin publishes, it opens by itself at that time with no further publish. A class may be a YouTube Live link that later becomes the recording. |
| D12 | Routine: a dated list built from the items that have dates, plus an optional routine PDF (as packages have). |
| D13 | Course instructors are display profiles (photo, name, Bangla and English bio), optionally linked to a staff Instructor account. A linked instructor answers Q&A on the course; instructors do not edit content in v1. Instructor pay for courses is out of scope; the Master Admin records it by hand in the Accounting section (a payee group), which replaced the offline instructor pay pages on 28 Nov. |
| D14 | Video: YouTube, unlisted. The link never appears in page source or public data, our own player covers YouTube's logo, title and links, and the player carries a student watermark **outside the picture** (section 8). Bunny Stream comes later; each class has a video source field so the move needs no rebuild. No device limit in v1. |
| D15 | Progress: a class counts as done at about 80% watched, or by "Mark as done". Course percentage, and "Continue where you left off" on the dashboard. |
| D16 | Q&A under each class: visible to every student in the course, live at once, staff can hide; answered by admins and the course's linked instructors; text only. |
| D17 | Course announcements (reusing announcements, new audience) and a course WhatsApp link shown only to enrolled students. |
| D18 | Reviews: enrolled students only (full or instalment), 1 to 5 stars and a comment, with the same moderation as exam reviews. |
| D19 | Extras that already exist for exams: categories with filters, favourites, "Popular" and discount tags, cover photo, Bangla and English fields. The staff side shows courses on the student's page, in Finance, Payment records, Enrolments and the audit log. |
| D20 | Certificates later; waiting for the client's template. |
| D21 | "Courses" in the top menu and student sidebar. The student dashboard gets a Courses door and one **Exams** door that replaces the MCQ and Written doors and opens a page with those two doors. `/mcq` and `/written` keep working. The landing page (`/`) keeps the old-site styling. |
| D22 | The old course system (before the exam site) is removed from the code and the student site. **Books stay** for a later shop. See section 2.3 for what happens to the old tables. |

## 2. Where things stand (checked 25 Nov 2026)

### 2.1 Production

**Update 29 Nov:** production moved to the new box `symam-vps` (72.62.69.214) on 26 Nov and is at **Flyway 107.2** since 28 Nov
(accounting, `ca7f97ae`). The old `(admin)` pages and old course code are gone from `lms/integration` but still live until the
course release. The figures below are from 25 Nov.

Flyway 107, `api.jar` dated 24 Nov 18:09. 263 students, 6 Instructors, 2 System Admins, 1 Master Admin. 15 exam categories,
4 packages (3 published), 166 exams, 7 offline batches, 75 admissions. Uploaded files take 650 MB; 81 GB free. Old course and
book tables (`courses`, `content_nodes`, `materials`, `enrollments`, `lecture_progress`, `course_categories`, `books`, old
`payments`): all 0 rows.

`https://symamlaw.com/courses` answers 200 with the old admin page (the `web/src/app/(admin)` route group), behind its own login.
`/books`, `/book-orders`, `/students`, `/payments` and `/admins` in that group are reachable the same way. Nothing links to them.

### 2.2 What the new feature reuses

| Need | Existing piece |
|---|---|
| Online payment | `SslCommerzGateway` (it builds the return and IPN URLs from the order path; a course order needs its own path, `/api/v1/course-orders/{tranId}/return` and `/ipn`), `LiveExamPaymentRecheck`, receipt PDF pattern. |
| Exam access | `live_exam_grants` with a source (`ORDER`, `MANUAL`, `BUNDLE`, `OFFLINE`) and `access_ends_at`; one active EXAM grant per student and exam (`live_exam_grants_exam_unique`, `WHERE revoked_at IS NULL`). A course adds the source `COURSE`. |
| Instalment maths | `InstallmentCalculator` (standing, row states, ACCESS_REVOKED) and `InstallmentSchedule`; reused as plain code, not as tables. |
| Staged edits | `LiveExamModuleRevision` and `PackageRevisionService` (JSON payload, change list, Master Admin publish, "changes waiting" badge). |
| Reviews | `live_exam_reviews` and its moderation services and staff Reviews page. |
| Announcements | `AnnouncementAudience` (add a `COURSE` audience). |
| Favourites | `student_favourites` (add a course target). |
| Routine PDF, WhatsApp link, cover photo | `ModuleRoutinePdfService`, `ModuleWhatsAppController`, the package cover upload. |
| PDF materials | `PdfUploads`, `PdfViewCopies` and the PDF viewer (older-phone fix of 22 Nov) with `PdfWatermark`. |
| Notices and mail | `StudentNoticeWriter`, `ExamMailQueue` (kinds re-created by migration, as V84 does), staff notifications. |
| Feature switch | `OfflineAdmissionSwitch` pattern (`app.offline-admission.enabled`); courses get `app.courses.enabled` and a web build flag. |

### 2.3 The old course system and the books

The old code is tied to the books: `books.cover_file_id` and `materials.book_id` point at `materials`, `materials.course_id` at
`courses`, old `exam_modules.course_id` at `courses`, and `BookService`, `FileController`, `FileAccessService`,
`ExamAccessService` and `ExamModuleService` read the old course repositories.

So stage 0 removes the old **course code and pages**, and leaves the old **tables** alone (empty, harmless). They are dropped
together when the book shop is rebuilt, since that work replaces how books store files anyway. To avoid name clashes the new
tables use the prefix `lms_` and the new Java package is `com.coachingcenter.api.lms`. Web routes use `/courses`.

## 3. Scope

**In:** everything in section 1, for students, Master Admin, System Admin and linked Instructors.

**Out (v1):** certificates (D20), Bunny Stream (D14), device limits, coupon codes, comments with images, instructor pay
calculation, course instalments for exam packages, offline batch defaults, a mobile app screen.

## 4. Who does what

| Action | Master Admin | System Admin | Instructor (linked) | Student |
|---|---|---|---|---|
| Create a course, edit (staged) | Yes | Yes (staged) | No | |
| Publish a course or its staged changes, archive | Yes | No | No | |
| Set price, discount, instalment options, grace, access rule | Yes (staged) | Yes (staged) | No | |
| Grant a course (one student or a batch), extend access, custom plan | Yes | No | No | |
| Record an office payment | Yes | Yes (flagged for review) | No | |
| Void a payment, refund | Yes | No | No | |
| Answer or hide Q&A | Yes | Yes | Own courses | |
| Moderate reviews | Yes | As for exam reviews today | No | |
| Course announcements | Yes | As for exam announcements today | No | |
| Buy, pay instalments, watch, ask, review | | | | Yes |

The "As for … today" rows copy the current exam permissions so nothing new needs deciding.

## 5. Data model (new tables, prefix `lms_`)

All money is `NUMERIC(12,2)` BDT. Every table has `created_at`, `updated_at`, and `version` where staff edit it.

| Table | Purpose and main columns |
|---|---|
| `lms_categories` | Course categories: Bangla and English titles, position, soft delete. |
| `lms_courses` | The live version: category, titles and descriptions (bn, en), cover, price (0 allowed = free course), `discount_percent`, `discount_ends_at`, `popular`, `grace_days` (default 3), access rule (`NONE`, `FIXED_DATE`, `DAYS`) with its date or days, WhatsApp link, status (`DRAFT`, `PUBLISHED`, `ARCHIVED`), `published_at/by`, `video_watermark` on. |
| `lms_course_revisions` | One staged revision per course: the whole course as JSON (sections, items, instructors, payment options), who and when. Same shape as `live_exam_module_revisions`. |
| `lms_change_log` | What each publish changed, as `live_exam_change_log`. |
| `lms_sections` | Course, titles, position. |
| `lms_items` | Section, position, kind (`CLASS`, `EXAM`, `MATERIAL`), titles, `free`, `available_from`, and by kind: video source (`YOUTUBE`, later `BUNNY`), video id, duration in minutes, live flag, teacher's notes (bn, en); exam id or package id; PDF stored name, size, `downloadable`. |
| `lms_instructors` | Display profile: name (bn, en), bio (bn, en), photo, optional `user_id` of a staff Instructor. |
| `lms_course_instructors` | Course, instructor, position. |
| `lms_payment_options` | Course, label (bn, en), list of parts as rows in `lms_payment_option_parts` (seq, amount, due as days after purchase **or** a date). |
| `lms_routine_pdfs` | Optional routine PDF per course. |
| `lms_enrolments` | Student, course, source (`ORDER`, `MANUAL`, `BATCH`), pricing fixed at enrolment (list price, discount, agreed total, option used), `started_at`, `access_ends_at`, `extended_by/at`, `revoked_at/by/reason`. One live enrolment per student and course. |
| `lms_instalments` | Enrolment, seq, amount, due date (fixed at enrolment, dates resolved). |
| `lms_orders` | SSLCommerz orders: student, course, enrolment (null for the first order), purpose (`FULL`, `INSTALMENT`, `BALANCE`), amount, `tran_id`, status, `val_id`, as `live_exam_orders`. |
| `lms_payments` | Every money row against an enrolment: online (order id) or office (method `CASH`, `BKASH`, `NAGAD`, `ROCKET`, `BANK`, reference, paid on), receipt number, `recorded_by`, `review_status` for System Admin entries, void fields. |
| `lms_progress` | Student, item, seconds watched, `done_at`, `last_opened_at`. |
| `lms_questions`, `lms_answers` | Q&A per class item: author, body, hidden fields. |

Changes to existing tables (additive, previous build still runs):

- `live_exam_grants.source` gains `COURSE`, and a nullable `lms_enrolment_id`.
- `live_exam_reviews` gains `course_id`; the one-target check becomes three targets.
- `student_favourites` gains `course_id`; the same check change.
- `student_notices`, `exam_outbound_mail` and staff notification kinds gain the course kinds (section 12), re-created from their
  last definition as V84 does.
- `payment_edits.kind` gains `COURSE` so Payment records can correct office payments.

## 6. Access rules

1. **Can see the item list:** anyone, for a published course. Locked items show a lock; dated items show their date.
2. **Can open a free item:** any signed-in student, once its `available_from` has passed.
3. **Can open a paid item:** a student with an enrolment that is live (not revoked, not past `access_ends_at`) and **not
   locked**, once its `available_from` has passed.
4. **Locked** is worked out when asked, never stored: the oldest instalment not fully paid has `due_on + grace_days` before
   today (Dhaka date). A job at 00:05 Dhaka sends the notices and updates the exam grants; payments, voids and refunds update the
   grants at once. The content check never waits for the job.
5. **Exams in the course.** At enrolment, each paid exam (or package) item gives a `COURSE` grant with the enrolment's end date,
   unless the student already holds an active grant for it (then nothing is added and nothing is taken away later). On lock the
   job revokes the course's own grants with reason "course instalment overdue"; on unlock it makes new grants that keep the old
   start, as `InstallmentPlanService` does on restore. A free-in-course exam gets its grant when a signed-in student first opens
   it. Exam rules (window, attempts, results, leaderboard) are unchanged.
6. **Video id** is sent only by the play endpoint (section 8), only to a student who may open the item, and only to staff.

## 7. Money

- **Full price:** list price, less the discount while it lasts. Price 0 makes the whole course free: "Enrol" makes an enrolment
  with no order.
- **Instalments:** the student picks an option at checkout. Parts are scaled by the discount (whole taka; any remainder goes on
  the last part) and the dates resolved, then fixed. The first part is paid by SSLCommerz to start; the enrolment is made by the
  IPN or the return, whichever comes first, as for exam orders.
- **Later parts:** "Pay now" on My courses and the course page pays the oldest due part, or "Pay everything left".
- **Office payment:** Master Admin or System Admin records it on the student's course page; the receipt is the same layout.
  System Admin entries show in a "To review" list for the Master Admin, who can void with a reason.
- **Custom plan (Master Admin):** agreed total and parts typed by hand, for one student, from the staff Enrol page.
- **Grant:** Master Admin, free or at a set price (then a plan or one payment), to one student or every active admission of an
  offline batch.
- **Refund:** Master Admin only, as for exam orders; it revokes the enrolment and its course grants.
- **Finance and Payment records:** course income shows as its own line; office payments are editable through `payment_edits`.

Rules:

1. Instalment options exist only on a course with a price above 0.
2. A part with a **fixed date already past** at purchase is added to the first payment. An option whose every date has passed is
   not offered.
3. On save, the last due date of every option must fall before the access end (fixed date, or enrolment plus N days at its
   longest part). The Pricing tab says which option breaks it.
4. One open SSLCommerz order per student and course; starting a new one cancels the old, as for exam orders. A payment must be
   at least the part due, and at most everything left.
5. A payment above the part due is applied to the next parts in order. A later price or option change never changes an
   enrolment already made.

## 8. Video player and protection

- **Play endpoint:** `GET /api/v1/me/lms/items/{id}/play` returns a short-lived, scrambled video id. It is never in the HTML,
  the public course data or the item list. The scrambling only keeps the id out of plain sight; it is not encryption.
- **Player:** YouTube IFrame API on `youtube-nocookie.com` with YouTube's controls off. Our own controls: play and pause, seek
  bar, back and forward 10 s, speed 0.5× to 2×, full screen (our full screen, so the cover stays on; on iPhone the player fills
  the window instead). No quality picker: YouTube chooses the quality. A clear layer over the picture takes every click, so
  YouTube's logo, title, "Watch on YouTube", share, the pause-screen "More videos" and the end-screen suggestions cannot be
  reached. Right-click is off on the player.
- **Channel settings:** embedding allowed, not monetised. The save check calls YouTube's public oEmbed, which also fails when
  embedding is off.
- **Watermark (D14):** nothing is drawn on the picture. Like the PDF viewer's strips, the player frame has a thin strip below
  the picture (and above it in full screen) with the student's name, phone and the school mark. A screen recording can crop the
  strip; that is the cost of keeping the picture clean.
- **Progress:** the player reports the stretches watched every 15 s and at pause; each second counts once, and 80% of the
  length marks the class done.
- **What this does not stop:** someone who opens the browser's developer tools can still find the video id, and screen
  recording cannot be stopped. YouTube's embed rules ask sites not to cover the player's branding; Shahriar accepted this risk
  on 25 Nov until the move to Bunny Stream.
- **Bunny Stream later:** set the item's video source to `BUNNY`; the play endpoint returns a signed link that expires and
  works only on symamlaw.com. No page changes.

## 9. Staged edits and publishing

Copy of the package flow: create makes a draft; the Master Admin publishes. After publish, every staff save writes to
`lms_course_revisions`; students keep seeing the live version. The Master Admin sees a "changes waiting" badge on the course and
in the staff menu, opens the change list (fields, sections, items added, moved, removed, price and options), and publishes or
discards. Items with a future `available_from` stay hidden until then without another publish. Removing an item a student has
progress on keeps the progress row; removing an exam item does not take back grants already given.

- An exam item's date is the exam's own window; `available_from` is optional on exam items and only hides the card until then.
- **Archive** (Master Admin): the course leaves the catalogue and takes no new students; enrolled students keep their access,
  instalments and reminders as before.
- **Delete:** only a draft course with no enrolments.

## 10. Student screens

| Page | Contents |
|---|---|
| `/courses` | Category tabs, filter, course cards (cover, title, instructors, classes count, price with discount tag, Popular, rating). |
| `/courses/[id]` | Public course page: description, what's inside (sections and items with lock, free and date marks), instructors, routine (list and PDF), price and options, reviews, "Enrol" or "Buy". Free classes open for signed-in students. |
| `/courses/[id]/checkout` | Full price or an instalment option, with the parts and dates shown before paying; then SSLCommerz. |
| `/courses/[id]/learn/[itemId]` | Redesigned 25 Nov (theatre layout): wide frame with no side menu; a slim line back to the course with "item N of M · K done"; the player (or PDF, or exam card) at full width, capped so it fits the screen; one action row under it (Mark as done, Questions in a dialog, Previous, and Next with the next item's title); then only this item's teacher's notes and PDFs. No course contents list or payment table here; a one-line notice only when an instalment is due soon or owed. |
| `/my-courses` | Each course with progress, next class, instalment status (paid, due soon, overdue, locked) and Pay now. |
| Dashboard | "Continue where you left off", and the doors: Courses, Exams. |
| `/exams` | The Exams door's page: MCQ and Written doors. |
| `/account/payments` | Course orders and office payments with receipts, next to exam ones. |

Q&A limits: 1000 characters, 10 questions a day per student, a student may delete their own question until it is answered.
A locked student still reads Q&A, but cannot post until unlocked.

Course pages carry link previews (title, description, cover) so a shared link shows properly on Facebook and WhatsApp.

Pages use the client mockup styling, as every student page except `/`. Bangla copy follows the existing terms (কোর্স, ক্লাস,
কিস্তি, …), written naturally, not translated word for word.

## 11. Staff screens

| Page | Contents |
|---|---|
| `/staff/courses` | List with status, enrolled count, income, "changes waiting". New course. |
| `/staff/courses/[id]` | Tabs: Details (titles, descriptions, cover, category, WhatsApp), Content (sections and items, drag to reorder, add Class / Exam / Material, free and date per item, YouTube link checked on save with title and thumbnail from YouTube's public oEmbed), Pricing (price, discount, instalment options, grace, access rule), Instructors, Routine (list preview and PDF), Students, Q&A, Reviews link, Changes and Publish (Master Admin). |
| `/staff/course-categories` | Categories. |
| `/staff/lms-instructors` | Instructor display profiles, link to a staff account. |
| `/staff/courses/[id]/students/[studentId]` | One student's enrolment: plan, payments and receipts, record office payment, extend access, revoke, refund (Master Admin), progress. |
| `/staff/enrol` | Gains "Course": grant to one student or a batch, custom plan. |
| `/staff/students/[id]` | Gains a Courses section. |
| `/staff/reviews`, `/staff/announcements` | Gain the course target and audience. |
| `/staff/finance`, `/staff/payment-records` | Course income and office payments; "To review" for System Admin entries. |
| Staff menu | Catalog group: Courses (All, Create), Course categories, Course instructors. |
| Staff quick search | Finds courses by title. |
| Watch report (Students tab) | Per class: how many enrolled students opened it and finished it. |

## 12. Notices and mail

Student notices: enrolled, payment received (receipt mail), instalment due in 3 days, due today, overdue, access locked, access
unlocked, access ending in 7 days, new class available (once a day, grouped), answer to your question, announcement. Staff
notifications: changes waiting (Master Admin), new question (admins and the course's instructors), System Admin payment to
review. Mail only for receipts, due, overdue and locked. Brevo was not delivering on 17 Nov; mail is checked before release.

## 13. API (outline)

Public: `GET /api/v1/lms/categories`, `GET /api/v1/lms/courses`, `GET /api/v1/lms/courses/{id}`, reviews.
Student: `GET /api/v1/me/lms/courses`, item open and play, progress, questions, `POST /api/v1/lms/orders` (full, option,
instalment, balance), receipts, `POST /api/v1/lms/courses/{id}/enrol` (free course), reviews, favourites.
SSLCommerz: `/api/v1/course-orders/{tranId}/return` and `/ipn` (the gateway takes the path per order type).
Staff: courses CRUD, revision get, save, discard, publish, change list; sections and items; payment options; instructors;
categories; enrolments (grant, batch grant, extend, revoke, refund, custom plan); payments (record, void, review); Q&A
(answer, hide); routine PDF; WhatsApp link.
New permissions: `LMS_READ`, `LMS_EDIT`, `LMS_PUBLISH`, `LMS_PRICE`, `LMS_GRANT`, `LMS_PAYMENT_RECORD`, `LMS_PAYMENT_VOID`,
`LMS_REFUND`, `LMS_QA_ANSWER`, `LMS_QA_MODERATE`, given to roles as in section 4. Every staff write goes to the audit log.

## 14. Stages

Each stage ends at its gate and waits for Shahriar's go. The whole feature sits behind `app.courses.enabled` (API) and a web
build flag, off in production until stage 9, so stages can be committed without showing anything.

### Stage U: the UI on sample data (first)

**How it works.** The pages fetch data through hooks in `web/src/lib/api/lms/*.ts`, written like the existing
`lib/api/exam/*.ts` (React Query, `apiRequest`). With `NEXT_PUBLIC_LMS_PREVIEW=1` on the dev server, those hooks answer from a
sample store in the browser (`lib/api/lms/preview/`) instead of the API: the same URLs, the same TypeScript types, a short fake
delay, and changes kept in the browser's local storage so saving, staging and publishing can be tried. The types written here
**are the API contract** for stages 1 to 7. A release build refuses to build with the preview switch on.

**What the sample store holds:** two categories; three courses (one free, one paid with two instalment options, one draft with
a staged change waiting); sections with classes (real unlisted-style YouTube test videos), a live class, exams pointing at
made-up exam cards, PDFs; instructors; reviews; Q&A threads; and switchable student states (not signed in, signed in not
enrolled, enrolled paid in full, on instalments up to date, due soon, overdue in grace, locked, access ended).

**A "preview" bar** at the top of every course page (dev only) switches the student state and the staff role (Master Admin,
System Admin, Instructor), so every screen can be seen in every state without making accounts.

**Screens in this stage:**

- Student: `/courses` catalogue, course page, checkout (ends at a fake "payment done" instead of SSLCommerz), learn page with
  the real player (covers, controls, watermark strip, iPhone full window), PDF item, exam item, Q&A, My courses with every
  instalment state, Pay now, dashboard Courses and Exams doors, `/exams`, menu and sidebar entries, `/account/payments` rows.
- Staff: course list, every course tab (Details, Content, Pricing, Instructors, Routine, Students, Q&A, Changes and Publish),
  change list, categories, instructor profiles, one student's enrolment page (record payment, void, extend, revoke, refund),
  Enrol page course section (one student, a batch, custom plan), "To review" list, staff menu.
- Both languages and phone width throughout.

**Also in this stage:** removal of the old `(admin)` web pages and their old tests (`tests/course-management.test.tsx` and the
old `components/course-*` files), since they hold `/courses`.

**Gate:** Shahriar clicks through a checklist on the dev server (list in the stage U progress note) and approves the screens,
or lists changes. Nothing reaches production in this stage.

### Stages after the UI

Each stage builds the API for one area and switches that area's hooks from the sample store to the real API. The screens stay.

| Stage | Contents | Gate |
|---|---|---|
| **0. API clean-up** | Remove the old course API code (`courses` package, old catalog course routes, `CourseRosterService`, course parts of `FileAccessService` and `ExamAccessService`, old `COURSE_*` permissions), keeping the book code and every old table. | Compiles; grep finds no old course route; books API untouched. |
| **1. Course shell** | Migration: categories, courses, revisions, change log, instructors, permissions, switch. Details tab, categories, instructor profiles, draft and publish, staged edits with change list on the real API. | Master Admin creates and publishes; a System Admin stages a change; Master Admin publishes it; dev with the sample DB. |
| **2. Content** | Sections and items, YouTube oEmbed check, PDF upload, free and dates, reorder, routine list and PDF, WhatsApp link. | A full course built on dev; change list shows item changes. |
| **3. Catalogue and learning** | Public course data, link previews, play endpoint, progress, PDF and exam items, My courses, Continue, favourites, reviews read. | Phone and desktop check; id not in page source; YouTube links cannot be clicked. |
| **4. Money** | Enrolments, payment options, SSLCommerz course orders, full and instalment checkout, Pay now and balance, free enrol, receipts, lock and unlock, exam `COURSE` grants, 00:05 job, reminders. | SSLCommerz sandbox on dev: full, instalment, late part locks then unlocks, balance; exam grant follows. |
| **5. Staff money and access** | Enrolment page, office payments and review list, void, refund, extend, revoke, grant one or batch, custom plan, Finance, Payment records, student page section, quick search, watch report. | Master Admin and System Admin walk-through on dev. |
| **6. Community** | Q&A, course announcements, reviews write and moderate, notices and mail, staff notifications. | Walk-through on dev; notices in both languages. |
| **7. Preview store removed** | Delete `lib/api/lms/preview/` and the switch once every area is on the API. | Grep finds no preview import. |
| **8. Tests** | Section 15. | Run when Shahriar says. |
| **9. Release** | Section 16. | Live checks done. |

## 15. Tests (written per stage, run only when Shahriar says)

- API ITs per stage: staged edit and publish rights; access matrix (free, paid, locked, ended, revoked, not yet available);
  lock date maths across Dhaka midnight and grace; discount scaling and remainder; SSLCommerz IPN and return in both orders,
  repeated IPN, failed and cancelled; office payment unlocks, System Admin review flag, void relocks; exam grant on enrol, skip
  when already held, revoke on lock, restore keeps start; refund; batch grant; play endpoint refuses without access; progress
  80%; Q&A visibility and hiding; reviews only for enrolled; `AuditLogIT` route list.
- Web tests: catalogue cards, course page states, checkout parts, player controls and cover layer, My courses states, staff
  tabs and change list, nav per role, Exams door.

## 16. Release

0. `lms/integration` already holds everything live on `demo/client-review` (phase 3.1); Brevo accepts the new box's IP; the client
   confirmed the YouTube channel settings (open item 6).
1. Back up the database and files on `symam-vps` and pull a copy to `F:\exam-vps-backups\`, note Finance totals (accounting lines
   included).
2. Build the web with `OFFLINE_ADMISSION=1` **and** the courses flag; empty API base (see the web build note).
3. Deploy API and web together; Flyway runs the new migrations (additive; the previous build runs on them).
4. Set `app.courses.enabled=true`.
5. Live checks (Master Admin): create a test course (draft), publish, staged change and publish, a free class plays on a phone,
   a **10 BDT** test purchase by instalment through SSLCommerz, office payment, lock by moving a due date, unlock, refund, Finance
   matches step 1 plus the test. Remove the test course.
6. Rollback: switch off `app.courses.enabled`, then the previous jar and web build if needed; tables stay.

## 17. Open items

1. **Watermark (D14):** the plan puts the name, phone and school mark in a strip below the picture, nothing on the picture.
   Confirm this is what "the player has a watermark" means.
2. **Certificate template** from the client (D20).
3. **Bunny Stream** cost estimate when the move is due (D14).
4. **Landing page door** to Courses: not planned; the landing keeps its old-site styling.
5. **Old tables** go with the book shop rebuild (section 2.3).
6. **YouTube channel:** confirm with the client that embedding is allowed and the channel is not monetised.

## 18. Risks

| Risk | Handling |
|---|---|
| YouTube acts on covered branding | Accepted for v1; Bunny later. |
| Video ids leak through developer tools | Accepted; watermark strip; Bunny later. |
| Lock wrongly hides content from a paying student | Lock is computed, office payment unlocks at once, tests on date edges. |
| Course grants clash with bought exams | Never revoke a grant the course did not make. |
| A release without the courses flag hides the feature | Build check, as was added for `OFFLINE_ADMISSION`. |
| The sample store reaches production | Release build refuses `NEXT_PUBLIC_LMS_PREVIEW`; stage 7 deletes the store. |
| The UI promises something the API cannot do | Stage U types are the contract; each API stage starts by checking them, and any change goes back into this plan. |
| Ads or channel links on the videos | Channel not monetised; covers over the player. |
| Staged revision JSON grows large | Items are small rows; a course of 300 items stays well under 1 MB. |
