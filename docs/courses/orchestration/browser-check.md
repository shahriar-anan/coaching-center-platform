# Online courses: browser check (phase 3.5, gate 3)

Written 30 Nov 2026 for Shahriar, the orchestrator, and the low-cost agents that run the check stages. It checks every course screen
and every course action in a real browser against the real API, as every role, at desktop and phone width, in English and Bangla.
**Nothing here starts without Shahriar's go.**

Read with [README.md](README.md), [contracts.md](contracts.md), [phase3.md](phase3.md) and the plan
[../course-feature-plan.md](../course-feature-plan.md) (sections 1, 4, 6 to 12).

## 0. How the work is split

| Who | Does |
|---|---|
| **Orchestrator** (Sonnet or Opus) | Stage B0 (set-up, the helper script, the data), stage B9's restarts, stage B10 (production migration rehearsal), triage, every fix, every test run, the re-check, gate 3. |
| **Check agents** (Haiku 5.5, high effort) | One agent per stage B1 to B8, **one after another** (they share one database and one browser profile per role). They click, look, compare with the expected result, and write results and findings. **They never change code, never fix anything, never restart a server.** |
| **Shahriar** | The go for each part (section 9), the decisions the orchestrator lists after triage, and an optional own look at the screens. |

Why this split: a low-cost model is good at following explicit steps and describing what it sees; fixing needs judgement and tests,
so the orchestrator keeps it. Every finding must carry enough detail that someone who did not see the screen can reproduce it.

## 1. Rules for every check agent (read first)

1. **Never edit, create or delete a file in any repository or worktree.** You write only under `F:\lms-browser-check\` and the
   findings file named in your stage's prompt.
2. **Never stop, start or restart a process.** If the site or the API does not answer, write a BLOCKED result and end your stage.
3. **Database:** only `cc_qa_lms`, only through `bc.sql(...)` from the helper, and only where a step says to. Never another database.
4. **No real money.** Payments go only to the SSLCommerz **sandbox** that the API is configured with. If a payment page does not say
   sandbox or test, stop and report a blocker.
5. **Do not work around a problem.** If a step fails, record it (section 5) and go on with the next step that does not depend on it.
   Mark steps that depend on a failed one as BLOCKED with the reason.
6. **Look at every screenshot you take** (open the image with the Read tool) before you judge the step. "The page loaded" is not a
   pass; the expected result of the step is.
7. **Write results as you go** (`bc.result`), not at the end, so a stopped run still leaves its findings.
8. Your final message is a short summary: counts of pass, finding, blocked; the finding ids with one line each; anything you could
   not do. Do not end your turn while a command you need is still running.

## 2. Set-up (stage B0, orchestrator)

### 2.1 Database `cc_qa_lms`

A fresh copy of the sample database **from before courses** (`F:\cc-releases\dev-db-backups\coaching_center_sample-before-courses-20261130.dump`),
so the API's own Flyway run applies V107_1, V107_2, V108, V111 and V112 again and the check starts with no course rows. Sample
accounts only; no personal data. `coaching_center_sample` and `coaching_center_dev` are not touched.

```
createdb cc_qa_lms
pg_restore --no-owner --no-privileges -d cc_qa_lms <that dump>
```

### 2.2 API (main checkout, `lms/integration`)

Stop the dev API started on 30 Nov (the orchestrator started it). Build the jar (`mvnw -q -DskipTests package`) and run it in the
background, output to `F:\lms-browser-check\notes\api.log`:

```
java -jar api\target\api-0.0.1-SNAPSHOT.jar --spring.profiles.active=dev --server.port=8092
  --DB_URL=jdbc:postgresql://localhost:5432/cc_qa_lms --SEED_ENABLED=false --SEED_DEV=false
  --COURSES_ENABLED=true --app.offline-admission.enabled=true --FILE_STORAGE_DIR=F:\lms-browser-check\files
```

- Mail: the dev profile only logs mail (`api.log`); no mail leaves the PC.
- SSLCommerz: the sandbox values of `api\.env` (checked 30 Nov: the base address is the sandbox). The gateway cannot call this PC
  back (IPN), so an order completes through the browser's return to `localhost:8092`. That is expected.
- Check: Flyway lines for the five migrations in `api.log`; `GET /api/v1/auth/session` with `X-Client-Type: web` answers 200;
  `GET /api/v1/lms/courses` answers 200 with `[]`.

### 2.3 Web (main checkout)

Stop the dev web started on 30 Nov. Delete `web\.next\dev`. Start `npx next dev -p 3000` with `NEXT_PUBLIC_COURSES=1` and
`NEXT_PUBLIC_OFFLINE_ADMISSION=1`, output to `F:\lms-browser-check\notes\web.log`. Port 3000 is required (the API allows only that
origin). Check `/login`, `/courses` and `/staff/courses` answer 200.

### 2.4 Tools folder and helper

```
F:\lms-browser-check\tools      npm init -y; npm i playwright   (Chromium 1255 is installed; match the playwright version to it)
F:\lms-browser-check\shots      screenshots
F:\lms-browser-check\files-in   test files: cover.png, photo.png, notes.pdf (2 pages), routine.pdf, big.pdf (> the PDF limit), not-a-pdf.pdf
F:\lms-browser-check\notes      api.log, web.log, results-B<n>.md, state.json
```

The orchestrator writes `tools\bc.mjs` and proves it with a two-step smoke script before any agent starts. It gives the agents:

| Function | What it does |
|---|---|
| `bc.open({ role, viewport, lang })` | Chromium headless; viewport `desktop` 1366×900 or `phone` 390×844 (`isMobile`, `hasTouch`); sets `localStorage.locale` (`en`/`bn`); logs in through `/login` as the role. Roles: `visitor`, `master`, `sysadmin` (staff1), `sysadmin2` (staff2), `instructor` (instructor1), `instructor2`, `student1` … `student6`. Passwords are read from `api\.env` or are the sample ones; never printed. Returns `{ page, close }`. |
| `bc.shot(page, stage, step, label)` | Full-page screenshot `shots\<stage>-<step>-<label>-<viewport>-<lang>.png`; returns the path. Also returns every console error and every API answer ≥ 400 since the last shot. |
| `bc.result(stage, step, status, note)` | Appends a row to `notes\results-<stage>.md`. Status: `PASS`, `FINDING <id>`, `BLOCKED`, `NOT RUN`. |
| `bc.finding({...})` | Appends a finding block (section 5) to the stage's findings file and returns its id (`B3-07`). |
| `bc.state.get(key)` / `bc.state.set(key, value)` | Ids shared between stages (course ids, item ids, enrolment ids), in `notes\state.json`. |
| `bc.sql(text, params)` | `psql` on `cc_qa_lms` only (refuses any other database name). For the steps that say so. |
| `bc.html(url)` | The raw HTML the server sends for a page (for page-source and link-preview checks). |
| `bc.apiAs(role, method, path, body)` | A direct API call as that role, for the access checks that say so. |

### 2.5 Accounts

| Role | Account | Use |
|---|---|---|
| Master Admin | from `api\.env` | authoring, publish, money, grants, refunds |
| System Admin | staff1, staff2 | staged edits, office payments (to review), corrections |
| Instructor | instructor1 (linked to a course profile in B1), instructor2 (not linked) | Q&A, own-course access |
| Students | student1 … student6 (`root1234`) | student6 has almost nothing (fresh buyer); the others as section 4 says |

## 3. How a stage is run (every check agent)

1. Read sections 1, 3, 5 and **your own stage only** in section 4. Read `notes\state.json` for ids from earlier stages.
2. Write one Playwright script per stage under `tools\` (`b3.mjs`), importing `bc.mjs`. Run it; fix **your script** (never the site)
   until each step runs. A step that cannot run because the site misbehaves is a finding, not a script problem.
3. Each step: do it, take the screenshots it asks for, open them, compare with **Expected**, then `bc.result`. Desktop English
   unless the step says otherwise; stage B8 is the phone and Bangla pass.
4. Every console error and every unexpected API answer ≥ 400 is a finding, even if the screen looks right.
5. Test data you create starts with `QA ` (`QA Course A`), so it is easy to tell apart.
6. At the end: the summary of section 1 rule 8.

## 4. The stages

Each step: **Do** and **Expected**. Ids from earlier stages are in `state.json`.

### B1. Staff set-up and authoring (Master Admin)

| # | Do | Expected |
|---|---|---|
| 1 | Open the staff menu. | Catalog group has Courses, Course categories, Course instructors. Money group still has Payment records and Finance. |
| 2 | Course categories: add `QA Law` and `QA Language` (en and bn titles), reorder them, rename one, try to delete one with no course. | Saved, order kept after reload, rename shows; delete works for an unused one (or a clear refusal). |
| 3 | Course instructors: add `QA Teacher One` with photo.png, bn/en bio, linked to instructor1's account; add `QA Teacher Two` with no account. | Both listed with photo and linked account name; the account picker lists only instructors. |
| 4 | Course list → New course `QA Course A` in `QA Law`. | Lands in the editor on Details; status Draft. Save `state.courseA`. |
| 5 | Details: en/bn summary and description, cover upload (cover.png), WhatsApp link `https://chat.whatsapp.com/QAtest`, Popular on. Save. | Saved; cover shows; reload keeps everything. |
| 6 | Content: section `QA Chapter 1`; add a **free class** with the YouTube link `https://youtu.be/jNQXAC9IVRw`. | The link check shows the title and thumbnail; save allowed. |
| 7 | Add a class with a bad link (`https://example.com/x`) and with a link to a missing video (`https://youtu.be/xxxxxxxxxxx`). | Refused with a readable message each time; no save. |
| 8 | Add a **paid class** (same link), a **dated class** opening in 5 days, a **live class** (live on), a **material** (notes.pdf, downloadable off), a class with an **attachment** (routine.pdf). | Each saves; the list shows free, lock and date marks. |
| 9 | Add an **exam item** (search the picker: type part of a title; pick an exam) and a **package item**. | The search filters after a short pause; Bangla titles match; both items save. |
| 10 | Upload big.pdf and not-a-pdf.pdf as a material. | Each refused with a readable message. |
| 11 | Second section `QA Chapter 2`; move an item between sections and up and down; delete one item. | Order kept after save and reload. |
| 12 | Pricing: price 5000; discount 10% ending in 10 days; option A "Two parts" (2500 now, 2500 after 30 days); option B with fixed dates, one of them already past; grace 3; access 365 days. | Saved. The preview of what a student pays shows the discount on each part; the past fixed date is folded into the first payment. |
| 13 | Pricing: set access to a fixed date earlier than an option's last due date. | Save refused, naming the option that breaks it. Put access back to 365 days. |
| 14 | Teachers and routine: add both teachers; upload the routine PDF. | Saved; the routine list shows the dated class. |
| 15 | Changes tab, then Publish. | Status Published; the public catalogue lists it. |
| 16 | New course `QA Course B` (free: price 0, one free class, one material). Publish. Save `state.courseB`. | Published; no instalment options offered for a free course. |
| 17 | New course `QA Course C`, Details only, do not publish. Save `state.courseC`. | Draft, not in the public catalogue. |
| 18 | Screens of this stage in Bangla (desktop): course list, editor tabs, categories, instructors. | Bangla labels everywhere; no English left in labels; no `courses.` keys showing. |

### B2. Staged edits, roles and access

| # | Do | Expected |
|---|---|---|
| 1 | System Admin (staff1): open `QA Course A`, change the summary and move one item. Save. | Saved as staged; a notice says the Master Admin publishes; no Publish button. |
| 2 | System Admin calls publish directly (`bc.apiAs('sysadmin','POST', '/api/v1/staff/lms/courses/<A>/publish')`). | 403. |
| 3 | Master Admin: course list and staff menu. | "Changes waiting" on `QA Course A` and in the menu; staff bell has a changes-waiting notification. |
| 4 | Master Admin: Changes tab. | The change list names the summary change and the moved item, before and after. |
| 5 | Visitor: the public page of `QA Course A`. | Still the old summary. |
| 6 | Master Admin publishes. | Visitor sees the new summary. |
| 7 | System Admin stages another change; Master Admin discards it. | Live version unchanged; no changes waiting. |
| 8 | Instructor1 (linked): staff course list. | Only `QA Course A` (the course naming `QA Teacher One`); its editor shows only the Questions tab. |
| 9 | Instructor1 opens `QA Course B` by address. | Refused with a readable page, no crash. |
| 10 | Instructor2 (not linked): staff course list. | No course, or an empty state; no error page. |
| 11 | Instructor1: open the URL of `QA Course B`'s material file through the staff file route (from B1's draft: `bc.apiAs`). | 403. The routine PDF of `QA Course A` opens (200). |
| 12 | Master Admin: archive `QA Course B`, check the public catalogue, restore it. | Archived: gone from the catalogue; restored: back. System Admin sees no Archive button. |
| 13 | Master Admin: delete `QA Course C` (draft, no students). Try deleting `QA Course A`. | C deleted; A offers no delete (or a clear refusal). |
| 14 | System Admin: try the Grant page, refund and void. | Not offered, or refused (Master Admin only, plan section 4). |

### B3. Public pages and learning (visitor and students; desktop English, phone where marked)

| # | Do | Expected |
|---|---|---|
| 1 | Visitor: top menu, `/courses`. | Courses in the menu; category tabs; search filters; cards show cover, teachers with photos, class count, price with the discount tag, Popular, rating. |
| 2 | Visitor: `QA Course A` page. | Description, syllabus with lock, free and date marks, teachers with photos and bios, routine list and PDF, price and both options with their parts and dates, reviews area, a Buy button. |
| 3 | `bc.html` of the course page. | Link preview tags (`og:title`, `og:description`, `og:image`) for the course; the YouTube id `jNQXAC9IVRw` does **not** appear anywhere in the HTML. |
| 4 | Visitor clicks the free class. | Asked to sign in (no player, no error). |
| 5 | student1 (not enrolled): open the free class. | Our player, not YouTube's controls: play, pause, seek bar, back and forward 10 s, speed 0.5× to 2×, full screen, no quality picker. A strip under the picture shows student1's name and phone. |
| 6 | Click the top-left and top-right corners and the centre of the picture, then right-click. | No YouTube page or new tab opens; no YouTube title or links reachable; right-click gives no menu on the player. |
| 7 | Let it play 20 s, pause, reload. | Resumes near where it stopped. "Mark as done" marks it done; the course page counts it. |
| 8 | Phone (390, touch): the free class, full screen button. | The player fills the window (with a "turn your phone" hint on a narrow screen); the strip stays visible. |
| 9 | student1: the paid class, the material and the exam item. | Each locked with a Buy prompt; opening the paid class's learn address directly is refused politely. |
| 10 | student1: the dated class. | Shows its opening date; cannot open. |
| 11 | student1: favourite `QA Course A`, reload, check the student's favourites or wish list. | Kept. |
| 12 | student1: dashboard. | A Courses door and one Exams door (no separate MCQ and Written doors). The Exams door opens `/exams` with MCQ and Written doors; `/mcq` and `/written` still work. Sidebar has Courses. |
| 13 | student1: `/my-courses`. | Empty state with a way to the catalogue. |
| 14 | student4: enrol in `QA Course B` (free). | Enrolled with no payment; its items open; My courses lists it. |
| 15 | Visitor: the archived-then-restored `QA Course B` page and a made-up course id. | B shows; the made-up id gives a not-found page, not a crash. |

### B4. Buying through the SSLCommerz sandbox

The gateway page is SSLCommerz's own. Use the test method it shows (card or mobile banking) and the test values printed on that page.
If the page cannot be completed by the script, record BLOCKED with screenshots of each gateway screen, so Shahriar can do that part.

| # | Do | Expected |
|---|---|---|
| 1 | student6: `QA Course A` → Buy → checkout. | Full price and both options shown with parts and dates before paying; the discounted figures; the access line. |
| 2 | Pick full price → Pay. | The browser goes to the SSLCommerz **sandbox** page with the discounted amount (4500). |
| 3 | Complete the sandbox payment. | Back on the result page: success, amount, receipt number, a receipt link. |
| 4 | student6: course page and My courses. | Enrolled, paid in full; the paid class, material and exam item open. |
| 5 | student6: open the exam item, then the exam it points at. | The exam card opens; the exam is accessible to student6 (start or its window shown), as an exam bought on its own would be. `bc.sql`: a `live_exam_grants` row with source `COURSE` for student6 and that exam. |
| 6 | student6: `/account/payments`. | A Course payments card next to exam orders; the receipt opens as a PDF with the right amount and no staff name. |
| 7 | student5: Buy `QA Course A` with option A → pay the first part. | Result success; My courses shows instalments, the next due date and Pay now. |
| 8 | student5: start Pay now, then **cancel** on the gateway. | Result page says cancelled; nothing paid; still one part owed. |
| 9 | student5: Pay now → complete. | Second part paid; status paid in full. (If option A had more parts, also try "Pay everything left".) |
| 10 | student3: Buy `QA Course A` with option B → first payment only. | The past fixed-date part was added to the first payment; later parts listed. Save `state.enrolStudent3`. |
| 11 | student2: start a full-price order, close the gateway tab without paying, open the result address again later. | Shows pending or failed clearly; no enrolment. |

### B5. Lock, unlock and access end (uses `bc.sql` on `cc_qa_lms`)

| # | Do | Expected |
|---|---|---|
| 1 | `bc.sql`: move student3's next unpaid part's due date to 2 days from today. student3: My courses and the course page. | Due soon notice; items still open. |
| 2 | Move it to 4 days ago (grace 3). | Locked: paid class, material and exam item locked with a pay prompt; free class, progress, Q&A history and old exam results still visible; My courses shows Locked and Pay now. |
| 3 | Master Admin: student3's enrolment page → Record payment with **no reference**. | The Record button stays off (or a clear refusal); the reference field says what it needs. |
| 4 | Record the owed part with reference `QA-REF-1`, method bKash. | Recorded; student3 is unlocked at once (reload as student3). The receipt has the reference. |
| 5 | `bc.sql`: set student3's `access_ends_at` to yesterday. student3: course page. | Access ended: paid items closed, a clear message, results still readable. |
| 6 | Master Admin: Extend access by 30 days. | student3's items open again. |

### B6. Staff money and records

| # | Do | Expected |
|---|---|---|
| 1 | Master Admin: `QA Course A` → Students tab. | Every enrolment with status, paid, due, progress; the watch report per class (opened and finished counts match B3 and B4 activity). |
| 2 | Open student5's enrolment page. | Plan, instalments, payments with receipts, progress per item; recorder shown as a name, online payments as Online. |
| 3 | Grant page: one student (student1) free; one student (student2) with a custom plan (two parts, first already due); a whole batch (pick a batch with onboarded students). | Each created; the batch shows created and skipped counts; a student already enrolled is skipped, not doubled. |
| 4 | System Admin (staff1): record an office payment (with a reference) on student2's custom plan. | Saved; marked "To review"; the Master Admin's course list shows it under To review; staff bell has a payment-to-review notification. |
| 5 | Master Admin: mark it reviewed. | Leaves the To review list. |
| 6 | Master Admin: void a payment with a reason. | Voided, shown struck or marked; the enrolment's standing follows (may relock). |
| 7 | `/staff/enrol`. | Has a "Give a course" card linking to the Grant page. |
| 8 | Staff quick search: type part of `QA Course A`. | Finds the course; opens its editor. |
| 9 | `/staff/students/<student6 id>`. | A Courses section listing `QA Course A` with a link to the enrolment. |
| 10 | Payment records: filter kind Course. | Office and online course payments listed, refunds not listed; online rows not editable. |
| 11 | System Admin: propose a correction of an office course payment (new amount, reason) without a reference, then with one. | Without: refused, the field named. With: waits for the Master Admin. |
| 12 | Master Admin: approve it. | The payment shows the new amount and "corrected"; the enrolment's paid total follows. |
| 13 | Master Admin: refund student2's enrolment (part of what was paid, with a reason). | Enrolment revoked; student2's paid items and the course exam close. |
| 14 | Finance for this month. | Course payments (income) and Course refunds (expense) lines with their own labels and colours; totals match the payments and refunds of this check. |
| 15 | Audit log, filtered to today. | Entries for publish, payment record, void, grant, refund, correction. |

### B7. Q&A, reviews, announcements, notices

| # | Do | Expected |
|---|---|---|
| 1 | student6: open the free class → Questions → ask a question. Try 1001 characters. | Posted and shown at once; the long one refused or cut at 1000 with a counter. |
| 2 | student6: delete the question; ask again. | Deleted while unanswered; the new one shows. |
| 3 | Instructor1: staff bell, then the course's Questions tab → answer. | A new-question notification; the answer posts with the teacher's name. |
| 4 | student6: the class and the notices page. | The answer shows; a notice "answer to your question" opens that class. |
| 5 | Master Admin: hide a question. | Students no longer see it; staff see it marked hidden. |
| 6 | Lock student3 again with `bc.sql` (next due date 4 days ago); student3 opens the free class and tries to post a question. | Locked student can read Q&A but cannot post. |
| 7 | student6: write a review (4 stars, comment). student1 (not enrolled) tries. | student6's review shows as theirs (pending if moderation applies); student1 has no review form. |
| 8 | Master Admin: Reviews tab → approve, feature, hide. | The public page follows each change. |
| 9 | Master Admin: Announcements tab → post one. | Enrolled students see it on the course page and get a notice; a visitor does not. |
| 10 | WhatsApp link. | Shown to enrolled students only. |
| 11 | student6: notices page. | Course notices (enrolled, payment received, answer, announcement) with readable titles in both languages; each opens the right page; note which tab they sit under. |
| 12 | `api.log`: mail lines. | Logged mails for the course receipt; record which course mails appear. |

### B8. Phone and Bangla pass

For each screen: phone 390×844 in Bangla, and desktop in Bangla. Course catalogue, course page, checkout, result, learn page (class,
material, exam item), My courses, `/exams`, dashboard, `/account/payments`, notices; staff course list, every editor tab, categories,
instructors, enrolment page, Grant page, Payment records (course rows), Finance.

| Check | Expected |
|---|---|
| Layout at 390 px | Nothing cut off or overlapping; tables scroll sideways or turn into cards; dialogs and sheets fit; the main button is reachable. |
| Bangla | No English left in labels or buttons; no raw keys (`courses.…`); numbers and dates in the site's Bangla style; wording that reads unnatural is a UX note, quoting the text and a better wording. |
| Console | No console errors on any of these screens. |

### B9. The switch off (orchestrator restarts, agent checks)

The orchestrator restarts the API with `COURSES_ENABLED=false` and the web with `NEXT_PUBLIC_COURSES=0`, then hands over.

| # | Do | Expected |
|---|---|---|
| 1 | Visitor and student1: menus, dashboard, `/courses`, a course page, `/my-courses`. | No Courses anywhere; course addresses give the not-found page; the dashboard shows the doors it showed before courses (note exactly what). |
| 2 | Master Admin: staff menu, Payment records, Finance, `/staff/enrol`, quick search. | No course entries, kinds, sources or cards. |
| 3 | `bc.apiAs('visitor','GET','/api/v1/lms/courses')`. | 404. |

The orchestrator then restarts both with courses on.

### B10. Production migration rehearsal (orchestrator only; production data)

Production data never leaves the PC; nothing of it is committed or published; the report gives counts only.

1. Restore the newest nightly dump (`F:\exam-vps-backups\nightly\db\`, 28 Nov 20:30 or newer) into `cc_qa_prod`. Check Flyway is at
   107.2 (by `installed_rank`).
2. Record counts: users by role, live exam grants by source, student notices, outbound mail rows, payment edits, offline fee payments,
   acc entries.
3. Start the jar on port 8093 against `cc_qa_prod` with courses **off**, every job off, mail empty, SSLCommerz pointed at a dead
   address, a throwaway payout key, files in a scratch folder. Check V108, V111, V112 apply and the API starts.
4. Counts again: identical. Turn courses on (restart), `GET /api/v1/lms/courses` answers `[]`; a staff page and a student page of the
   existing site still work.
5. Stop it, `dropdb cc_qa_prod`, delete the scratch folder.

## 5. Findings

Every problem is one finding block in `docs/courses/orchestration/browser-check/findings-B<n>.md` (sample data only, so it may be
committed). One problem per block; the same problem on several screens is one finding listing them.

```
### B3-07  <one line: what is wrong>
- Severity: blocker | bug | ux        (blocker: money, access or data wrong, or a step that cannot be done)
- Where: <URL>  · role <role> · <desktop|phone> · <en|bn>
- Steps: 1. … 2. … 3. …               (from a fresh login, enough for someone else to repeat)
- Expected: <from the step>
- Actual: <what happened, quoting any message exactly>
- Evidence: shots\B3-07-….png; console: "<line>"; network: <METHOD path> → <status> <body excerpt>; sql: <query> → <result>
- Notes: <anything else seen; a guess at the cause only if obvious, marked as a guess>
```

| Bug or blocker | UX note |
|---|---|
| Wrong number, wrong access (open when it should be locked, or locked when paid), money or data saved wrong | Wording, Bangla word choice, layout, order, emphasis |
| Error page, blank screen, crash, console error, unexpected 4xx or 5xx | A missing shortcut or default |
| A step that cannot be done, a refusal with no readable message | Anything that works but could be nicer |
| Text cut off or overlapping so that it cannot be read or used | |

## 6. Triage and fixes (orchestrator)

1. Read every findings file. Reproduce each bug and blocker (screenshot, API call or SQL); mark a finding that does not reproduce as
   `not reproduced` with how it was tried.
2. Group them: fix now (bugs and blockers), decision for Shahriar (a rule question, or a UX note worth doing), later (UX notes).
3. Send Shahriar the list of decisions and the UX notes in one message; wait for answers on those only. Bugs are fixed without
   waiting.
4. Each fix on `lms/integration`, one commit per finding (`Courses browser check: B3-07 <what>`), with a test that fails without it
   (web: `web/tests/lms/`; API: the course IT classes). Checks per fix, by the test schedule of 30 Nov:
   - API: the touched test classes through `lms-mvn.ps1 -Agent INT -Tests "..."`, run in a worktree (`F:\cc-wt\lms-w`, detached at the
     fix commit) so the running check API is not disturbed.
   - Web: typecheck, `npx vitest run tests/lms` plus the touched test files, eslint on changed files.
5. Rebuild the jar and restart the API (and the web if needed) only after the fixes of a batch pass.

## 7. Re-check

For each fixed finding, the step it came from (and the steps after it in that stage that depended on it) is run again by a check
agent with the same stage script, in a findings-only prompt: "re-run steps …; record PASS or a new finding". A fix that fails the
re-check goes back to section 6. Repeat until no bug or blocker is open.

## 8. Gate 3 and the report

1. One full API run (`-Full -ResetDb`), the full web suite, lint (no new errors), typecheck, `npm run build` with courses on.
2. Report `docs/courses/orchestration/browser-check/report.md`: verdict (ready, ready after decisions, not ready), the B10 result in
   counts, a table of every step with PASS, FIXED (commit), OPEN or NOT RUN, the fixes, the UX notes, what was not checked and why.
3. Update `docs/exam-site/current-api.md`, the plan's build log and ORCHESTRATOR-STATUS.md. Then the release plan (plan section 16)
   goes to Shahriar for his go.
4. Clean-up after Shahriar has read the report: stop the check servers, `dropdb cc_qa_lms`; screenshots stay until he says.

## 9. Order and go points

| Part | Runs | Needs |
|---|---|---|
| B0 set-up | orchestrator | **Shahriar's go** (this plan) |
| B1 → B8 | one Haiku agent each, in order; the orchestrator reads each summary before starting the next (a blocker in B1 can stop the rest) | the go above |
| B9, B10 | orchestrator (B9 with an agent for the checks) | the go above |
| Triage | orchestrator | — |
| Decisions | Shahriar | his answers |
| Fixes, re-check | orchestrator, agents | — |
| Gate 3, report | orchestrator | — |
| Release | plan section 16 | **Shahriar's go** |

Expected effort: B0 about an hour; each check stage 20 to 60 minutes of agent time; B4 depends on the sandbox page.

## 10. Check agent prompt (one per stage)

```
You are the course browser-check agent for stage <B-n>. Read F:\coaching-center-platform\docs\courses\orchestration\browser-check.md
sections 1, 3 and 5, and section 4 stage <B-n> only. Everything is already running: the site on http://localhost:3000, the API on
http://localhost:8092, database cc_qa_lms. Use the helper F:\lms-browser-check\tools\bc.mjs (read it first) and write your script as
F:\lms-browser-check\tools\<b-n>.mjs. Ids from earlier stages are in F:\lms-browser-check\notes\state.json.
Rules: never edit any repository file, never start or stop a process, database cc_qa_lms only through bc.sql and only where a step
says, sandbox payments only. Do every step in order; open and look at every screenshot before judging; record every step with
bc.result and every problem with bc.finding (findings file docs\courses\orchestration\browser-check\findings-<B-n>.md is the only
file outside F:\lms-browser-check you may write). Do not fix or work around anything.
Your final message: counts of PASS / FINDING / BLOCKED / NOT RUN, each finding id with one line, and anything you could not do.
```
