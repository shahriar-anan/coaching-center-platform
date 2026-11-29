# Triage of the browser check (30 Nov 2026)

B1 to B10 ran. 75 findings in `findings-B*.md`. Evidence is in each block. "Confirmed" means the orchestrator checked it in code,
data or the browser; every other row rests on the check agent's evidence and is reproduced when it is fixed (plan section 6).

## Done

| Findings | State |
|---|---|
| B3-06, B3-09, B3-11, B3-13 | Fixed (`af1f355f`), re-checked in the browser |
| B3-12 | Not a bug (withdrawn: B3-13) |
| B5-03 | Not a bug: stale cache of the development server |
| B10 | Passed (`b10-rehearsal.md`) |

## Fix now (blockers and bugs, no decision needed)

| Order | Findings | What |
|---|---|---|
| 1 | B7-06 (blocker, confirmed) | Approve and Hide on a review fail: the web omits `featured`, the API requires it |
| 1 | B1-06 (blocker, confirmed) | No way to move an item to another section |
| 2 Money and access | B1-09 (confirmed) | Access-end check counts the first instalment's stored days |
| 2 | B5-05, B3-14 | Access end shown one day late |
| 2 | B4-03 | Payment history totals leave out course payments |
| 2 | B6-04 | Staff student page shows no exam access for course grants |
| 2 | B7-05 | A locked student can post a question on a free class |
| 2 | B6-07 (reason part) | Refund reason stored as the reference and not shown |
| 3 Wrong or raw text | B1-05, B2-03, B2-04, B4-01, B5-01, B6-03 | Raw keys, missing amount, wrong person in a notification |
| 4 Counts | B2-10 (confirmed), B4-02, B3-07 | Package shows 0 exams; 6 and 8 items in different places |
| 5 Pictures and files | B1-01, B1-02, B3-01, B3-03 | Images use the web origin; teacher photos on cards; link-preview picture |
| 6 Screens | B1-07, B1-10, B8-07, B2-09, B3-02, B3-05, B3-08 | Overlap, switches without labels, 403 call, missing due dates, sign-in prompt, turn-phone hint |

## Decisions for Shahriar

| # | Findings | Question | Recommendation |
|---|---|---|---|
| D1 | B6-06 | After a course refund the student keeps an older exam access given by hand | Keep: a course never takes away access it did not give (plan section 6) |
| D2 | B6-07 | The refund dialog has no method; refunds are saved as Bank | Add a method field (cash, bKash, Nagad, Rocket, bank) |
| D3 | B3-15 | A favourite course appears nowhere | Add a Courses tab to the Wish List |
| D4 | B5-04 | After access ends the page offers both "Pay the instalment" and "Buy again" | Show only "Buy again" once access has ended |
| D5 | B7-02, B7-03 | Course notices sit under the Exams tab | Course announcements under Announcements, the rest stay |
| D6 | B4-05 | An exam opened through a course still shows its price | Hide the price when the student has access |
| D7 | B9-01 | With courses off the dashboard shows one Exams door, not MCQ and Written | Show the old two doors while courses are off |

## UX notes (recommend fixing all of these with the bugs: small, low risk)

B1-03/B8-08, B1-04, B1-08, B1-11, B2-01, B2-02, B2-05/B5-02/B8-02, B2-06, B2-07, B2-08, B3-04, B3-10, B5-06, B5-07, B6-01, B6-02,
B6-05, B6-08, B7-01, B7-04, B7-07, B8-01, B8-04, B8-05, B8-06, B9-02.

## Later (recommend after the release)

| Findings | Why later |
|---|---|
| B4-04 | Bangla-only names missing on receipts: the receipt font; check the exam receipts too, which may share it |
| B6-09 | Activity log shows raw codes: the log page is older than courses |
| B8-03 | "MCQ" and "Written" in Bangla pages: mostly the existing catalogue wording |
| B3-16 | A made-up course address answers 200 with the not-found page |

## Not covered by the check

- The revoke, edit-payment, add-exam and add-PDF dialogs in the phone and Bangla pass.
- The native right-click menu on the player (headless browser).
- Sent mail content: mail is only logged on this PC.
- The previous production version on the upgraded database (rollback path).
