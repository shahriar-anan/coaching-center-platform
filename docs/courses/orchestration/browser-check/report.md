# Course browser check: report (30 Nov 2026)

## Verdict

**Code ready to release.** No blocker or bug found by the check is open. The release still waits on the items outside the code in
`../../release-plan.md` section 4 (G6 to G9): live email, Shahriar's look and an iPhone video, the YouTube channel, and the go.

## Checks on the final code

| Check | Result |
|---|---|
| Browser check B1 to B9 (sample data, desktop and phone, English and Bangla, SSLCommerz sandbox) | 75 findings |
| Browser re-check of the fixes (`recheck.md`) | 44 checked: 38 fixed, 6 reported broken; 5 of those then fixed and confirmed (B3-10 was a timing error of the check), B1-09 left as below |
| API full suite, rebuilt database | 1670 tests, 2 test mistakes, fixed and rerun green; no `api/src/main` change since |
| Web full suite (after the last fix) | 349 files, 2374 tests pass |
| Web typecheck; lint | Clean; 7 old errors, none new |
| Web production build | Passes with courses off and on |
| B10 / G5 migration rehearsal on production copies | Pass (`b10-rehearsal.md`, `g4-g5-rehearsal.md`) |
| G4 rollback to the live release after course use | Pass |

## Findings

| State | Findings |
|---|---|
| Fixed, confirmed in the browser | B1-01, B1-02, B1-04, B1-05, B1-06, B2-03, B2-04, B2-06 to B2-10, B3-01, B3-02, B3-05, B3-10, B3-14, B3-15, B4-01 to B4-03, B4-05, B5-01, B5-05, B6-01, B6-03 to B6-05, B6-07, B6-08, B7-01 to B7-06, B8-04, and the others listed as fixed in `recheck.md` |
| Fixed and confirmed by the orchestrator earlier | B3-06, B3-09, B3-11, B3-13 |
| Fixed, covered by code and tests only (not looked at again) | B2-02, B2-05/B5-02, B3-03, B5-04, B5-07, B6-02, B7-07, B8-05, B8-06, B8-08, B9-01, B9-02 |
| Not a bug | B3-12 (withdrawn), B5-03 (development server cache), B6-06 (decision D1: a course never removes access it did not give) |
| Counted with B3-13 | B3-07 (not looked at again) |
| Not changed | B1-09 pop-up: the save is rightly refused and the message on screen names the option; the pop-up does not. B2-01: no "changes waiting" mark in the staff menu (the course list and the bell show it). B3-04: the access line moves between tabs. B3-08: the turn-your-phone hint is for iPhone, not testable here. B5-06: an empty new end date means no end, and the hint says so |
| Later (agreed) | B3-16, B4-04, B6-09, B8-03 (and the English word "PDF" of B8-02) |

## Fixes found outside the numbered findings

- Before the browser check, a code review fixed seven bugs (`1d343bf4`): archived-course instalments, exam access after an
  extension and for exams added later, payments on revoked enrolments, voiding a refunded payment, re-enrolling a free course.
- A course exam grant an admin takes away is not given back by the nightly sync.

## Not covered

- A real iPhone; the player's native right-click menu.
- The refund save from the browser (covered by a server test); the revoke, edit-payment, add-exam and add-PDF dialogs in the phone
  and Bangla pass.
- Sent mail (mail is only logged on the PC, and live mail is refused by the mail provider today).
- The scheduled jobs running on their own at night.
