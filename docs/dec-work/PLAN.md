# December work plan: what to build (six parts)

Status: plan, 3–4 December 2026. Nothing is built. Six separate pieces of work, each built by its own agent in its own worktree and merged into `dec/integration` (see README.md for how the work is run). Tests: agents compile only; the full API and web suites run once after everything is merged (README section 6). No release until Shahriar says go.

| Part | What | Database change | Decision still open |
|---|---|---|---|
| 1 | Routine upload: Instructor optional, Word files | None | None (B1 agreed 3 Dec) |
| 2 | Stale Brevo mail is dropped, not sent late | None (uses SKIPPED) | None, unless EXPIRED is wanted (2.4) |
| 3 | Leaderboard download for Master Admin and System Admin | None | Columns (3.2) |
| 4 | Course video goes black after 10 to 16 seconds | None (web only) | None |
| 5 | Phone optional for students (asked only at payment) | None | None (agreed 4 Dec) |
| 6 | Courses section on the landing page, after the packages | None (web only) | None |

---

## Part 1. Routine upload

Sample files: `20th BJS Foundation Batch- DECEMBER. - 02 Batch.pdf` and `.docx` in this folder.

### 1.1 What is wrong today

1. The reader (`OfflineRoutineReader.header`) needs six header labels on one line: Date, Day, Subject, Instructor, Topics, Time. The December routine has five: Date, Day, Subject, **Lecture**, Time. The upload is refused with "This PDF does not match the routine format."
2. The upload dialog only offers PDFs (`accept="application/pdf,.pdf"` in `routine-upload-dialog.tsx`), and the API refuses any file that does not start with `%PDF-` (`OfflineRoutineService.pdfBytes`). A Word file cannot be chosen or uploaded.

### 1.2 Part A: Instructor optional, "Lecture" accepted (API, reader only)

Files: `OfflineRoutineReader.java`, `OfflineRoutineStudentCopy.java`.

- Header: Date, Day, Subject and Time are required. Instructor is optional. Topics is required, under any of: Topics, Topic, Lecture, Lectures.
- `Header` keeps the columns it found, so the column ranges (midpoints between neighbouring labels) are built from the labels that exist. Today they assume six fixed slots.
- Instructor column missing, or present with empty cells: the row is taken with `instructorText = ""` and no instructor. `OfflineRoutineService` already allows this (rows with empty text skip name matching and do not block the confirm).
- Student copy: with no Instructor column there is nothing to paint out, so only the watermark is applied. `finish()` gives a null instructor cell in that case (today it reads `bounds[2]`/`bounds[3]` unconditionally).
- The exam-routine fallback stays. The class-routine header is tried first.
- "Lecture" also appears inside body cells (`Lecture-01`, a bare `Lecture` on 26-12). Only whole labels on the header line are matched, so body cells are not affected.

### 1.3 Part B: Word (.docx) files (B1, agreed 3 Dec)

- API: accept `.docx` as well as PDF, checked by content, not name: PDF starts `%PDF-`; Word is a zip (`PK`) containing `word/document.xml`. Old `.doc` is refused: "Save it as .docx or PDF". 20 MB limit stays.
- New dependency: Apache POI (`poi-ooxml`), in the jar. No server install.
- How (refined 4 Dec, so nothing after the upload changes and no migration is needed): a Word file is turned into a PDF at upload, and from then on it is handled exactly like an uploaded PDF.
  1. `OfflineRoutineDocx.toPdf(bytes, title)` reads the first table whose header row has the Part A labels with Apache POI (cell text only; a vertically merged cell's continuation is blank, which the reader already carries down).
  2. It draws the rows with PDFBox as a plain table in the **standard six-column layout** (Date, Day, Subject, Instructor, Topics, Time; Instructor blank when the Word file has none), Helvetica, A4 landscape, one line per cell, the header on the first page only (the reader takes later pages as body, so a repeated header would become a row). The title line above it is "SYMAM LAW · <batch English name> · Routine".
  3. `upload()` then runs the existing PDF path on those bytes: `OfflineRoutineReader.read`, rules, preview. The drawn PDF is stored as the "original", named like the upload with `.pdf` in place of `.docx`. At confirm the student copy is made from it as from any PDF (names painted out, watermark).
  4. The .docx itself is not kept (keeping it would need a new column).
- Bangla in the Word table: the API has no Bangla font and PDFBox cannot shape Bangla, so a Word file whose table has a character Helvetica cannot draw is refused with: "This Word file has text the system cannot read yet (for example Bangla in the table). Save it as PDF and upload the PDF." The title and text outside the table are ignored, so the December file (English table, Bangla title) is accepted.
- Web: `accept` adds `.docx` and its MIME type; helper text and the `notPdf` error become "PDF or Word (.docx)" in English and natural Bangla.

---

## Part 2. Stale Brevo mail

Background: in November, when the Brevo quota came back, many old mails went out at once. Rule from the owner: a mail that did not go through within a short window is dropped and never sent. Brevo currently rejects mail from symam-vps (72.62.69.214) until the owner adds the IP under Brevo > Security > Authorised IPs. That is a manual owner step, not a code bug, and no Brevo setting is touched.

### 2.1 What the code does today (re-checked 3 Dec)

- `ExamMailDelivery.deliverOne()`: sends a PENDING row of `exam_outbound_mail`. No age check. On failure `attempt_count` +1; at 3 (`MAX_ATTEMPTS`) the row is FAILED.
- `ExamMailService.scan()`: every 5 minutes (first run 5 minutes after start), sends every PENDING row, oldest first, no age limit. The `ExamMailWorker` thread sends the batches queued after commit.
- So a row that fails twice stays PENDING and is tried again on every scan; any PENDING row is sent however old it is, including after a restart or a long outage.
- `SmtpExamMailSender` turns a refused mail into a plain `IllegalStateException`. The SMTP code is logged in `SmtpEmailSender` but does not reach `ExamMailDelivery`, so the caller cannot tell a quota or auth error from a bad address.
- Status check constraint (V34): PENDING, SENT, SKIPPED, FAILED. Unique key (kind, message_key); insert is `on conflict do nothing`.

### 2.2 Step 1: diagnosis (read-only, before any code)

On symam-vps, read-only `psql` through the usual ssh script pattern. Counts and ids only, never addresses:

- Rows by status and kind; PENDING rows by age (how many would expire on the first scan after release).
- Rows where `updated_at - created_at` is over 30 minutes, by status and day.
- SENT rows per minute, to find bursts.
- API logs: `exam mail send failed` and `Email send failed ... smtpCode=` lines, by hour.

Limits to say plainly in the report: production moved to symam-vps on 26 Nov with data from 25 Nov, so the old box's logs are gone; November bursts can only be seen in the table timestamps. Whether Brevo itself held mail and released it at quota reset (hypothesis 2) can only be seen in Brevo > Transactional > Logs, which the owner checks; it is not assumed.

### 2.2a Diagnosis result (4 Dec, read-only on symam-vps; counts only, no addresses)

- Table covers 4 Nov to 3 Dec (1,727 rows; the 25 Nov to 26 Nov gap is the lost window). **No PENDING rows now.** **No row anywhere has `updated_at` more than 30 minutes after `created_at`**, so the table shows no mail sent late, on the old box or the new. Hypothesis 1 (old PENDING rows flushed after a restart) has no support in the data we have; the old box's own logs are gone.
- Bursts exist but are publish batches, not late sends: 14 Nov 07:00 UTC 290 mails, 15 Nov 03:00 to 07:00 UTC about 920 mails, all `EXAM_TIME` (1,562 sent in total). Exam-time mail has been off since 15 Nov. Smaller bursts of 20 to 60 an hour on 9 to 13 Nov are the same kind.
- Whether Brevo held mail over quota and released it at the reset (hypothesis 2) cannot be seen from our side. Brevo > Transactional > Logs shows it: look for mails created long before their "sent" time around the November quota reset.
- Since the move (27 Nov): 47 rows FAILED after three tries, all between 26 Nov and 3 Dec (receipts and reminders). 184 send failures in the API log, **all `AuthenticationFailedException`, 525 5.7.1 Unauthorized IP address**, last one 3 Dec 17:49 UTC. This is the Brevo IP block and not a code bug. `SmtpEmailSender.smtpCode` returns "none" for this exception (no return code on it), so the stop rule must also read the code from the response text (sent to agent B).
- Conclusion: the age limit and the stop rule are still right as protection, because they remove the risk of a bulk flush when the IP is allowed, but nothing found shows that a flush happened on the new box. The November burst, if it happened, was inside Brevo.

### 2.3 Step 2: age cutoff

- New property `app.exam-mail.max-age-minutes`, default 30, in `application.properties`.
- In `deliverOne()`, after the lock and status check, before preparing: if `created_at` is older than the limit, mark the row SKIPPED, set `updated_at`, log `exam mail expired id=... kind=... ageMinutes=...` (ids only), and do not send.
- Unique key check: an expired row keeps its (kind, message_key), so the same message cannot be queued again. That is the rule the owner asked for (dropped, never sent). Checked per kind:
  - Receipts (payment, installment, offline fee, course): key is the payment or order id, a one-time event. Dropped means no receipt mail; the receipt stays in the app.
  - Installment and offline-fee reminders: key includes the due date and the week (`installmentKey`), so the next week's or next stage's reminder has a new key and is not blocked. Only the dropped one is lost. The in-app notices are separate and not affected.
  - Course (LMS) reminders: key per course mail; confirmed while building that a later reminder uses a new key. If any job uses a key with no date in it, that is reported, not silently changed.
- Publish batches: rows are created just before they are sent; a 30-minute limit is far above a batch's sending time (about 1 s per mail), so a normal batch is not cut.

### 2.4 SKIPPED or a new EXPIRED status

Recommended: SKIPPED, with the "expired" log line to tell it apart. No migration, so all three parts stay jar and web only. A new EXPIRED status needs V113 to drop and re-add `exam_outbound_mail_status_check`; low risk, but it is a migration. Only if you want expired mail countable in the database later.

### 2.5 Step 3: fail fast on quota or auth errors

- `SmtpEmailSender.DeliveryResult` gains the SMTP code; `SmtpExamMailSender` throws a typed `MailRefusedException(code, summary)` (summary already has addresses masked).
- A refusal is "stop sending" when the code is 421, 451, 452, 454, 530, 534 or 535, or the response mentions quota, limit, rate, authoris(z)ed or IP. Connection failures (no code, host unreachable) also stop.
- `deliverOne()` returns an outcome. On "stop": the failing row's attempt is counted as today, and the scan or worker batch ends at once; the rest stay PENDING, untouched, and the age cutoff decides their fate on later scans. One log line: `exam mail stopped reason=... remaining=...`.
- A plain per-mail failure (bad address, 550 to one recipient) keeps today's behaviour: count the attempt, move on.

### 2.6 Step 4: fire-and-forget mail in `SmtpEmailSender` (report, change only if needed)

Verification, password reset and similar: one thread, an in-memory queue of 50, 10 s connect, read and write timeouts, no retry, nothing stored. Finding from reading the code: it cannot release mail late. A full queue refuses and logs the mail; a restart loses the queue; at worst 50 mails × 30 s is about 25 minutes of drain. No change planned. The only effect is that during the IP block these mails fail at once (the user can ask for the code again).

### 2.7 Step 5: release record

A short entry in the release record docs (`docs/exam-site/reports/client-review-deploy.md` and a release-plan file), in the style of the "Release record" commits, written when the change is released.

---

## Part 3. Leaderboard download (Master Admin and System Admin)

### 3.1 What is there today

- One leaderboard for both MCQ and written exams: `GET /api/v1/live-exams/{id}/leaderboard` (`LiveExamLeaderboardService.board`). Staff see name, rank, score / maximum, percent. Written results appear once released, MCQ once posted.
- Staff page: `web/src/app/(staff)/staff/exams/[examId]/leaderboard/page.tsx`, open to all staff (instructors only after results open). No download.
- The repo already serves CSV downloads with a UTF-8 byte order mark so Excel reads Bangla (`FinanceController.entriesCsv`, accounting `entries.csv`). The same pattern is used here.

### 3.2 Plan

- API: `GET /api/v1/live-exams/{id}/leaderboard.csv`. Allowed for Master Admin and System Admin only, checked by role, not only by permission, so an instructor and a student get 403 even though they can see the board. Same ranking code as the screen (`board(..., marker=true)`), so the file always matches the page.
- Columns (recommended, same as the page): Rank, Name, Score, Maximum, Percent, plus the exam title, type (MCQ or Written) and download time in the first lines. **Question:** do you also want the student's phone or registration number in the file? The page does not show them today; adding them is easy but it puts contact data in a file that can be passed around.
- File name: `leaderboard-<exam-title-slug>-<yyyy-mm-dd>.csv`. Private, no shared cache. An audit entry is recorded (who downloaded which exam's board), ids only.
- Web: a "Download" button on the staff leaderboard page, shown only to Master Admin and System Admin, disabled while the board is empty. English and natural Bangla text using the existing term "মেধাতালিকা".
- Students: nothing changes.

---

## Part 4. Course video goes black after 10 to 16 seconds

Reported 4 Dec on symamlaw.com (Contract Act, Lecture-03): the picture turns black, the clock stops (00:00:16) and the button still shows Pause.

### 4.1 Cause (found by reading the code; not yet reproduced in a browser)

1. `learn-page.tsx` passes `onProgress={() => void refresh()}`, a new function on every render.
2. In `video-player.tsx`, `flush` is a `useCallback` that depends on `onProgress`, and the teardown effect `useEffect(() => () => { flush(); playerRef.current?.destroy(); ... }, [flush])` depends on `flush`.
3. The first progress report with watched seconds goes out about 15 s after play (`REPORT_EVERY_MS`). Its reply calls `refresh()`, which invalidates every course query; the page re-renders with a new `onProgress`, so `flush` changes, so React runs the teardown: **the YouTube player is destroyed**, its frame is removed and the box is black.
4. The player's own state is not reset, so it still says "playing" (Pause icon) and the clock stays where it was. Pressing play does nothing, because the player is gone.

Any other re-render of the page does the same: for example the course queries refetching when the student comes back to the tab. The code has been like this since the course release (25 Nov build, live 30 Nov).

Side effect: only the first ~15 seconds of each play were reported, so students' watched time since 30 Nov is undercounted. "Mark as done" still works by hand. Past progress cannot be rebuilt.

### 4.2 Fix (web only, `video-player.tsx`, small)

- Keep `onProgress` in a ref, so `flush` depends only on `itemId` and does not change when the page re-renders.
- The teardown (send the last stretch, destroy the player) runs only when the player leaves the page or the item changes, not on re-renders.
- Safety net: if the player is ever gone while our state says playing, reset to the paused cover with the Play button, so the student can start again instead of facing a black box.
- `learn-page.tsx`: wrap `onProgress` in `useCallback` as well (belt and braces).

### 4.3 Check after the fix

Play a class for 2 minutes: the picture stays, the clock runs, a progress report goes out every 15 s and the done count updates. Switch to another tab and back: still playing. Pause, play, seek, full screen, end screen and Next still work. Then the same on the live site after release.

---

## Part 5. Phone optional for students

Request (4 Dec): many students do not want to give a phone number after Google sign-in. Decisions agreed 4 Dec: ask for the phone only at payment; the email registration form makes the phone optional too; the video strip shows name and student code when there is no phone.

### 5.1 What is there today

- The database already allows no phone: a Google sign-up creates the account with `phone = null` (`GoogleAccountTx.create`). Nothing in the schema changes.
- After Google sign-in, `phoneRequired` in `/auth/me` sends the student to `/set-phone` (`login/google/page.tsx`).
- `StudentPhoneGuard.require` blocks: starting and retaking an exam (`LiveExamSittingService.take`, `retake`), paying for an exam or package (`LiveExamOrderService.initiate`), paying for a course (`LmsOrderService.initiate`). `StudentOwnAccessService` gives `PHONE_REQUIRED` as a reason, and the exam and package pages show an "Add phone" button for it.
- The home page shows an "Add your phone" nudge.
- The email registration form and `RegisterRequest` require phone and email. Login takes a phone or an email (`AuthService.findForLogin`), so an account with only an email can still sign in.
- SSLCommerz requires `cus_phone` on every payment (`SslCommerzGateway`), so a paying student must give one.
- The course video strip shows name and phone (`LearnItemService.watermark`).

### 5.2 Changes

API:
- Exams: remove the phone check from `take` and `retake`. `StudentOwnAccessService` no longer gives `PHONE_REQUIRED` for a free path; for a paid path the phone is collected on the payment sheet instead (below).
- Payment (exam, package, course): the initiate request takes an optional `phone`. If the account has no phone, the request must carry one; it is checked with `PhoneNumbers.normalize`, refused if another account already uses it (same rule as `/me/phone`), saved to the account, then sent to SSLCommerz. If the account has a phone, the field is ignored. Error: "Enter your mobile number to pay." in English and natural Bangla.
- `RegisterRequest.phone` becomes optional. When given, the same checks as today (format, not already used).
- `/auth/me`: `phoneRequired` stays in the response for older pages but is always false for a student; a new `hasPhone` tells the web whether to ask on the payment sheet.
- Watermark: when there is no phone, the second part is the student code (`name · code`).
- Purchase notice mail to the Master Admin: shows "—" for no phone.

Web:
- After Google sign-in: straight to `next` or home; no redirect to `/set-phone`.
- `/set-phone`: stays (for anyone who wants to add one), with a "Skip" link and wording that says it is optional. Its guard no longer bounces a student who already has a phone away from a link they followed on purpose.
- Home nudge: worded as optional and dismissible (remembered on the device).
- Exam and package pages: no "Add phone" button; the normal Buy or Start button shows.
- Payment sheets (`purchase-sheet.tsx` for exams and packages, the course checkout page): a mobile number field shown only when `hasPhone` is false, with a line saying it is needed by the payment gateway and is saved to the account.
- Register form: phone field no longer required, hint says "Optional".

Not changed: phone-and-password students (they sign in with it); offline admission form (has its own mobile field); staff search (email still works).

### 5.3 Checks after the change

New Google account: lands on home, no phone page; starts a free exam; buys an exam, sees the phone field, pays in SSLCommerz sandbox; second purchase does not ask again; course video strip shows name and code. Email registration without phone: account created, login by email works. Existing student with a phone: nothing changes.

---

## Part 6. Courses on the landing page

Request (4 Dec): a courses section on the landing page, after the exam section, styled close to it.

### 6.1 What is there today

`LandingPage` (`components/student/landing/landing-page.tsx`, shown to visitors and signed-out users on `/`) has: Hero, Numbers, ExamCategories (MCQ/Written switch with categories), Featured ("Our packages": up to 4 `PackageCard`s, centred grid, "See all" link), Upcoming, Steps, Reviews, Contact, Closing. Courses appear only in the menu and on `/courses`. The page comment still says "this site sells exams only".

### 6.2 Changes

- New `components/student/landing/courses.tsx`, placed right after `Featured` (the packages) and before `Upcoming`, so all exam sections come first, then courses.
- Same look as the packages section: the same `Section` with centred title, subtitle and a "See all" link to `/courses`; the same grid (`md:grid-cols-[repeat(auto-fit,minmax(15rem,21rem))]`, centred, cards stacked on phones); the existing `CourseCard` from the course catalogue, so cover, title, teachers, rating and price look as on `/courses`.
- Data: the public course list (`useLmsCourses(null, "")`), newest 4 published courses. Skeleton while loading; the section hides itself when there are no courses or the courses switch (`NEXT_PUBLIC_COURSES`) is off.
- Text: "Our courses" / "আমাদের কোর্স", subtitle "Recorded classes, notes and exams in one course." with a natural Bangla line matching the packages line; "See all" uses the existing `landing.seeAll`.
- Update the page comment that says the site sells exams only.

### 6.3 Check

Signed out on `/`: the section shows after "Our packages" on desktop and phone, cards open the course page, "See all" opens `/courses`, Bangla and English both read right. With no published course the section is not there.

---

## Cross-check of the six parts

- Files: Part 1 touches `offline/` and the routine upload dialog; Part 2 touches `exams/ExamMail*`, `auth/SmtpEmailSender`, `exams/SmtpExamMailSender`, `application.properties`; Part 3 touches `exams/LiveExamEvaluationController`, `LiveExamLeaderboardService`, the leaderboard page and `staff-ops.ts`; Part 4 touches only `components/lms/student/video-player.tsx` and `learn-page.tsx`; Part 5 touches `auth/` (guard, register, me), `LiveExamSittingService`, `LiveExamOrderService`, `LmsOrderService`, `StudentOwnAccessService`, `LearnItemService.watermark`, the purchase sheet, course checkout, Google login, set-phone, register and home pages; Part 6 touches only `components/student/landing/`. Overlaps: Parts 2 and 5 both touch `exams/` but different files, except that Part 5's "—" for no phone is in `ExamMailTexts`, which Part 2 does not edit. Parts 4 and 5 both touch course code, but in different files (`video-player.tsx` vs `LearnItemService`). The en/bn message files are shared and only appended to.
- Dependencies: only Part 1 adds one (Apache POI). Part 3 uses plain CSV, no new library.
- Database: none of the three needs a migration (with SKIPPED in 2.4). Prod stays at Flyway 112; rollback is the previous jar and web build.
- Behaviour to know before release (Part 2): while the Brevo IP block lasts, any mail queued is refused and, after 30 minutes, dropped for good, including payment receipts. That is the owner's rule, but it means receipts from the blocked period never go out by mail. The diagnosis (2.2) counts how many PENDING rows the first scan after release will drop.
- Order: agents work in parallel; merge order and gates are in README.md section 5.
- Release build: `OFFLINE_ADMISSION=1`, `NEXT_PUBLIC_API_BASE` empty, check the chunks before the swap. Live checks after release: upload the December PDF and the .docx on a real batch and discard the preview; download one MCQ and one written leaderboard as Master Admin; check an instructor gets no button and a 403; check the API log for `exam mail expired` and `exam mail stopped` lines.
