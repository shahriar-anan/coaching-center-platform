# December work: browser check report (T4a)

Run 4 Dec 2026 (about 01:45 to 03:45 Dhaka) on `dec/integration`, against the scratch database `coaching_center_dec` (a copy of the sample database; the sample itself was never started against). API on 8092 with courses and offline admission switched on, web on 3000 (`next dev --webpack`, courses and offline admission on). No browser tool was connected to the session, so every check was driven by Playwright (`playwright-core` in the scratchpad) using the installed Chrome 158, headless. Screenshots and downloaded files are in `F:\cc-wt\dec-browser-evidence\` (outside the repo). The scripts are in the session scratchpad and are not committed.

Setup slip, fixed: the API was first started without `OFFLINE_ADMISSION_ENABLED=true`, so `/api/v1/me/admissions` and the offline-batch routes answered 404 (shown by the browser as a CORS error). Restarted with the switch on, as in production. Not a code problem.

## Result by part

| Part | Checks | Result |
|---|---|---|
| 6 Landing courses (F) | F1 section after "Our packages", 4 newest cards, See all; F2 card and See all open; F3 phone width, Bangla, no raw keys; F4 hides cleanly | **Pass** (10 of 10, plus F4: 2 published = 2 cards, none = no section and no heading, 6 restored = 4 cards) |
| 4 Course video (A) | A1/A2 3-minute play; A3 tab switch; A4 pause, play, back and forward 10 s, 1.5x, full screen, end screen; A6 watched seconds | **Pass** (see note 1) |
| 5 Phone optional (E) | E1 register without phone; E2 home reminder wording; E3 free exam starts; E4 payment sheet for exam, package and course; E5 saved and not asked again; E6 student with a phone; E7 set-phone Skip and save once; E8 video strip | **Pass** (see note 5 for what was not exercised) |
| 3 Leaderboard CSV (D) | D1 file for Master Admin and System Admin on MCQ and written; D4 no button and 403 for instructor, student, anonymous; D5 disabled on empty board; D6 audit rows; D7 formula guard | **Pass** (API 14 of 14, browser 11 of 11, plus audit and formula checks) |
| 1 Routine upload (C) | C1 picker accepts PDF and Word; C2 December PDF; C3 December Word; C4 November PDF; C5 wrong files | **Pass, with one finding** (note 2) and one fix made (note 3) |
| 2 Stale mail (B) | B1 age limit on the scheduled scan | **Pass** |
| Regression sweep | R1 session survives reload for four roles; R2/R4 17 staff and 13 student pages; R5 phone width; R6 Bangla | **Pass** (38 of 40 sweep lines; the two others are instructor 403s that are expected, see note 6; 15 of 15 for Bangla and phone width) |

## Notes and findings

1. **Video.** With the fix, the player survives the page refresh after each progress report. In the clean run the clock read 2:51 at the 175-second mark, one frame throughout, and 12 progress reports about every 15 s; the stored watched ranges run 0 to 183 s in 15 s steps (before the fix only the first 15 s could be counted). Headless Chrome shows a YouTube "error 5" at about 43 s in about half the runs; a bare YouTube page with no app code does the same, so it is the test browser (no hardware video decoding), not the fix. The clean run was the fourth attempt. **A real browser with a real screen still needs a human look (T5).** After the error the player shows its own "The video cannot play right now. Try again" cover.
2. **Finding: the December PDF puts one class under the wrong date.** "Penal Code, Lecture-10" is read as 18 Dec; the table says 19 Dec (the Word file gives 19 Dec, correct). Cause: in the PDF the 19 Dec date sits at the bottom of its two-row block, below both lines, and the PDF reader gives a date to the row above it, so the 19 Dec date goes to the second row and Lecture-10 inherits 18 Dec. The other 25 classes are identical between the PDF and the Word file. The preview does not flag it; the admin can correct the date in the preview. This is how the PDF reader has always attached dates; this PDF is the first one with that layout. **Not fixed.** Options: upload the Word file for this routine (exact); or teach the PDF reader to use the table's rule lines. Needs Shahriar's decision.
3. **Fix made during the check (commit 1e8006cf).** The upload dialog threw away the API's reason for refusing a file and showed only "Check the highlighted fields and try again" with nothing highlighted. It now shows the reason: the Bangla-table, old `.doc` and not-a-routine messages under the file field, and "This PDF does not match the routine format." for a file with no routine table. Three new web tests; routine and batch-pay tests (40) pass.
4. **Minor wording, not changed.** The preview button says "Confirm 27 classes" but 26 are made (the "Exam" row on 30 Dec has no time and is left out, as the preview warns). The "does not match the routine format" sentence says PDF even for a Word file.
5. **Not exercised in the browser, and why.** E2 Google sign-up (needs a real Google account and the Google redirect for localhost); E9 the Master Admin purchase mail showing "—" for no phone (needs a payment to complete, and the sandbox payment was stopped at the gateway page, with the order and the saved phone confirmed); A5 Next to another item; C6 the student's own view of the confirmed routine (needs a student admitted to the batch; the student copy file itself was checked); R3 a full exam sitting (no sample exam is open now: the free one has no scheduled time. What was proven instead: the start call for a phoneless student answers 200 where it used to answer 403 "phone required"); the bundle purchase sheet (the bundle flag is off by default); the "exam mail stopped" rule on a real Brevo refusal (proven by the suite; watch the log after release). A real student copy picture (names painted out) was checked by its text layer: the November original has 36 name mentions, the student copy has none.
6. **Instructor 403s.** `instructor1` gets 403 on the exam categories list and on the leaderboard of an exam they are not assigned to. Those endpoints are not part of this work and the answers are the existing access rules.
7. **Mail.** A pending row 45 minutes old was marked SKIPPED at the next scan with `exam mail expired id=… kind=PAYMENT_RECEIPT ageMinutes=48` (ids only, no address); a 10-minute-old row went through normal processing instead.

## Test data left in the scratch database

Accounts made for the check (`e1-…`, `e2-…`, `e3-…`, `e4-…`, `e5-…`, `e6-…@example.test`, password `Passw0rd!xyz`); two planted mail rows (`dec-browser-*`); routines and classes in the three offline batches; sandbox orders. Course data was restored to six published courses; the course video was pointed at a longer public video. All of it lives only in `coaching_center_dec`.

## Open before T5

- Decision on note 2 (PDF date reader).
- Shahriar's own browser pass: the shortlist in BROWSER-CHECK.md section 5, on a real screen, desktop and phone.
