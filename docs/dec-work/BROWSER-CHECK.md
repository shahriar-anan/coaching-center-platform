# December work: browser check plan (T4 and T5)

Written 4 Dec 2026. It starts only when **both full suites are green** (round 2: full API suite, then full web suite, README section 6). It checks every change from 3–4 Dec in a real browser, on the integrated code (`dec/integration`), against a scratch copy of the sample database. Nothing here touches production, the main checkout or the sample database itself.

## 1. Who does what

| Step | Who | What |
|---|---|---|
| T4a | Orchestrator | Prepares the environment (section 2) and the test data (section 3). Runs every check below it can run itself: server side (database rows, API log lines, files) and, where a browser tool is connected in the session, the clicks too. Records each result in `BROWSER-CHECK-REPORT.md`. |
| T4b | Orchestrator, fixes | A failed check is traced to its part, fixed on `dec/integration` with a commit naming the part, and the affected tests plus the check are repeated. If the fix touches code, the full suites run once more before T5. |
| T5 | Shahriar | Clicks through the shortlist in section 5 on his own browser (desktop and phone width). His word closes the check. |

If no browser tool is connected to the session, T4a is the environment, the data and the server-side evidence, and the clicking is Shahriar's (T5) using the same steps. The report says which checks were driven by whom.

## 2. Environment (T4a, orchestrator)

All from `F:\cc-wt\dec-int`. Dev servers must be off first (ports 3000 and 8092 free), and the full-suite lock free.

1. **Scratch database.** `CREATE DATABASE coaching_center_dec TEMPLATE coaching_center_sample` (needs no open connection to the sample). The sample is never started against. Dropped at the end, with Shahriar's word.
2. **API on 8092** (memory: dev-server-start): `SERVER_PORT=8092`, `DB_URL=jdbc:postgresql://localhost:5432/coaching_center_dec`, `SEED_DEV=false`, **`COURSES_ENABLED=true`**, started with `Start-Process mvnw.cmd -q spring-boot:run -Dspring-boot.run.profiles=dev`, output to `api\var\api-dev.log`. Check: `GET /api/v1/auth/session` with header `X-Client-Type: web` answers 200. Dev has the SSLCommerz sandbox settings (callback `http://localhost:8092`), so a sandbox payment can finish. The dev mail sender logs instead of sending, and `DEV_EXPOSE_EMAIL_CODES` shows activation codes.
3. **Web on 3000** (CORS only allows port 3000): in `web\`, **`NEXT_PUBLIC_COURSES=1 NEXT_PUBLIC_OFFLINE_ADMISSION=1 npx next dev --webpack -p 3000`**. The default compiler refuses the shared `node_modules` link in a worktree (seen 4 Dec), so `--webpack` is required. A dev 404 on an existing route means: stop, delete `web\.next\dev`, start again.
4. **Accounts** (password `root1234` for the sample ones): `student1@example.com`, `staff1@example.com`, `instructor1@example.com`; Master Admin from `MASTER_ADMIN_EMAIL` / `MASTER_ADMIN_PASSWORD` in `api\.env`. A **System Admin** account is created from the Master Admin's staff accounts page if the sample has none. A **phoneless student** is made by registering with an email and no phone (check B3).
5. **Browser.** Desktop window plus a 390 × 844 phone-width window (DevTools device bar). Language switch tested in both English and Bangla. Evidence (screenshots) goes to `F:\cc-wt\dec-browser-evidence\` (outside the repo).

## 3. Test data to prepare

| Needed for | What | How |
|---|---|---|
| Course video (A), landing courses (F), course payment (E) | Two published courses, each with one **free** class item that has a real public YouTube video of at least 3 minutes, one course with a price | Staff course editor as Master Admin. The link check uses YouTube's public oEmbed (needs internet; no key). |
| Routine upload (C) | An offline batch, with the December files | Batch from the staff offline-batches page. Files: `docs\offline-admission\20th BJS Foundation Batch- DECEMBER. - 02 Batch.pdf` and `.docx`, and the November PDF (`...NOVEMBER.pdf`) as the "still works" case |
| Leaderboard (D) | One MCQ exam and one written exam with results | From the sample seed (see `docs\exam-site\qa\seed-map.md`); if a board is empty, sit the MCQ exam as `student1` and release the written results as staff |
| Mail (B) | Access to the scratch database (`psql`) and `api\var\api-dev.log` | Read-only except for the one back-dated row in check B1 |

## 4. The checks

Each check: **Do** → **Expect**. Pass or fail goes in the report with the evidence file name.

### Part 4: course video (A)
- **A1** As `student1`, open the course with the video, press Play, let it run **3 minutes** without touching the page. **Expect:** the picture stays; the clock runs past 0:16 and keeps running; the Pause icon matches the picture. (This was the bug: black after 10–16 s.)
- **A2** During A1 watch the API log and the page: **Expect** a progress report about every 15 s (`POST .../progress` in the network tab, or the log), the "x of y done" count on the page updating without the video restarting.
- **A3** Switch to another browser tab for 30 s and back. **Expect:** still playing (or paused where the browser paused it), no black box.
- **A4** Pause, Play, seek by the bar, back 10 s, forward 10 s, speed 1.5×, full screen on and off, let it reach the end. **Expect:** all work; the end screen shows Replay and Next.
- **A5** Open the next item of the course from Next. **Expect:** the new item starts from its own Play button, with no leftover time from the old one.
- **A6** Database: `lms_progress.seconds` for the item has more than the first 15 seconds counted.

### Part 6: courses on the landing page (F)
- **F1** Signed out, open `/`. **Expect:** after "Our packages" and before "Upcoming" a section "Our courses" (Bangla: "আমাদের কোর্স") with the course cards, same grid, centred title and a "See all" link.
- **F2** Click a card, then "See all". **Expect:** the course page, then `/courses`.
- **F3** Phone width: cards stack, nothing scrolls sideways. Switch language: both read naturally.
- **F4** Hide the section: unpublish both courses (or stop the web with `NEXT_PUBLIC_COURSES` unset). **Expect:** no empty heading is left.

### Part 5: phone optional (E)
- **E1** Register with an email, name and password, **leaving the phone empty**. **Expect:** the form accepts it (hint says optional), the activation code step works (code shown in dev), you sign in with the email.
- **E2** Google sign-in with a **new** Google account (the dev Google client is set up for `localhost`; if Google refuses the redirect, record it and leave this to the live check after release). **Expect:** straight to the home page, no phone page. The home page shows a small optional, dismissible phone reminder.
- **E3** As that phoneless student: open and **start a free exam** and a priced exam you have access to. **Expect:** it starts; no "Add phone" blocking.
- **E4** Priced exam, package, **bundle** (needs the bundle flag on) and a priced course: press buy. **Expect:** a "Mobile number" field on each payment sheet (sentence: the gateway needs it and it is saved). Empty or invalid number: a message, no request sent. A number another account uses (`student1`'s): "already used by another account". A valid new number: the sandbox payment page opens; finish the sandbox payment.
- **E5** After E4, database: the user row now has the phone in `+880…` form. Buy something else: **no** phone field this time.
- **E6** Existing student with a phone (`student1`): no phone field anywhere, payment sheet as before.
- **E7** `/set-phone` opened directly by a phoneless student: has a Skip link; empty submit goes on; a valid number saves once.
- **E8** The video of a course as the phoneless student: the name strip under the video shows the name and the **student code**, not an empty phone. For `student1`: name and phone as before.
- **E9** Master Admin's purchase mail for the phoneless buyer (dev log or the notification row): the phone shows "—".

### Part 3: leaderboard download (D)
- **D1** As Master Admin, open the staff leaderboard page of the MCQ exam. **Expect:** a "Download (CSV)" button. Press it. **Expect:** a file `leaderboard-<exam-title>-<date>.csv`. Open it in Excel: Bangla names readable (no mojibake), header lines (exam, type MCQ, downloaded time), then Rank, Name, Score, Full marks, Percent, in the same order as the page. A negative total, if any, shows as a number.
- **D2** Same for the **written** exam (Type: Written).
- **D3** As System Admin: the button is there and works.
- **D4** As the instructor and as `staff1` if staff is not an admin role: **no button**. Type the CSV URL directly while signed in as the instructor: **403**. As a student: 403.
- **D5** Empty board: button disabled.
- **D6** Database: one `LIVE_EXAM_LEADERBOARD_EXPORTED` audit row per download, with the exam id and the admin.
- **D7** A student whose name starts with `=` (rename one in the scratch database for this): the cell shows the text, not a formula result.

### Part 1: routine upload (C)
- **C1** Staff offline batch → Routines → Upload. **Expect:** the file picker lists both **PDF and Word (.docx)** files without switching the filter.
- **C2** Upload the **December PDF**. **Expect:** a preview, 27 rows, no instructor on any row, no "unmatched name" block, first row 5 Dec · Limitation Act · Lecture-01 · 3:45 PM. A warning that the 30 Dec "Exam" row has no readable time and will be left out. Confirm. **Expect:** 26 classes appear; the student copy (open it as staff) is a PDF with the watermark.
- **C3** Upload the **December Word file** to a second batch (or after discarding). **Expect:** the same 27 rows; the original opens as a plain PDF table; confirm works.
- **C4** Upload the **November PDF** (instructors present). **Expect:** exactly as before: instructor names matched, student copy has the names painted out. This is the regression check.
- **C5** Wrong files: an old `.doc`, a `.txt`, a 21 MB file, a Word file with Bangla text in its table. **Expect:** a clear message each, nothing saved.
- **C6** Student view of the confirmed December routine (`/routine`): shows no instructor column (there is none) and no error.

### Part 2: stale mail (B)
Mail cannot be sent from the dev box (it logs), so this part is checked by database and log, and the live behaviour is confirmed after release (section 6).
- **B1** Trigger a payment receipt by a sandbox purchase (E4). **Expect:** its `exam_outbound_mail` row goes PENDING → SENT within a scan. Then insert one back-dated PENDING row (`created_at` 45 minutes ago, a real user id, a unique key) and wait for the next scan (up to 5 minutes). **Expect:** the row becomes **SKIPPED**, the log has `exam mail expired id=… ageMinutes=45` with no address, and nothing is sent for it. A row 10 minutes old is sent.
- **B2** Log check: no email address appears in any `exam mail …` line.
- **B3** The refusal rule (stop on quota, login or IP errors) needs a real SMTP refusal; it is proven by `ExamMailAgeIT` and `MailRefusedExceptionTest` in the suite, and watched live after release (section 6).

### Regression sweep (everything the changes could have touched)
- **R1** Sign in and out as student, staff, instructor, Master Admin; the session survives a page reload (the `/me` change).
- **R2** Student home, exams list, an exam page, packages, `/courses`, a course page, My exams, results, notices: they open without errors (console clean).
- **R3** Take a free MCQ exam end to end as `student1` and see the result and the leaderboard (student view: rows only after the window, own position always).
- **R4** Staff: dashboard, exams list, results, offline batches, the accounting page, finance page open.
- **R5** Phone width for the landing page, a course page with the video, a payment sheet and the staff leaderboard page.
- **R6** Both languages on every page touched above. No raw keys (like `landing.coursesTitle`) show.

## 5. Shortlist for Shahriar (T5)

The ten things worth his own eyes, desktop and phone width:
1. A course video plays past one minute without going black (A1, A3).
2. The landing page shows the courses section after the packages (F1, F3).
3. A new Google or email student gets in with no phone and can start a free exam (E1–E3).
4. The payment sheet asks for the phone only when there is none (E4–E5).
5. The video name strip shows the student code for a phoneless student (E8).
6. The December PDF and the December Word file upload and confirm (C2, C3).
7. The November PDF still behaves as before (C4).
8. The leaderboard Download button for Master Admin and System Admin, and not for an instructor (D1–D4).
9. The downloaded CSV opens in Excel with readable Bangla (D1).
10. Overall feel of the pages in the sweep (R2, R5).

## 6. After the release (not part of T4/T5, listed so nothing is forgotten)

Live checks that cannot be done on the scratch box, each a small step on symamlaw.com: Google sign-in with a new account (E2, if not possible on dev); a real small payment with the phone asked (the 10 BDT test, `exam-site-launch-status`); Master Admin downloads one MCQ and one written leaderboard; the December routine is uploaded to the real batch and previewed; the API log shows `exam mail expired` or `exam mail stopped reason=525` lines while the Brevo IP block lasts; and, once Shahriar adds the VPS IP in Brevo, the first scan sends normally and no old mail goes out in a burst. Remind him that mail refused for 30 minutes is dropped for good.

## 7. Results

Recorded in `BROWSER-CHECK-REPORT.md` (created at T4a): one line per check, pass or fail, who drove it, the evidence file, and for each failure the fix commit. T5 starts when every T4a line is a pass.
