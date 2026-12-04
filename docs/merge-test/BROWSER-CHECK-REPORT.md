# Browser check report: course subcategories + admin result lists

Run 5 Dec 2026, about 05:20 to 05:45 Dhaka, on `test/courses-exports` (merge of `65d5cd9f` and `9e2fb74d`).
Scope: only the segments that changed (course browse and staff categories; the admin result lists and downloads). The regression sweep (R1 to R3) was not run, as requested.
Driven by Playwright (`playwright-core`) with the installed Chrome, headless. No browser tool was connected to the session, so Shahriar's own pass is still needed (see the end).

## Setup

- Full API suite on `cc_merge_it` (fresh database): **BUILD SUCCESS, 1,725 tests, 0 failures, 0 errors, 0 skipped**, 17 min 46 s. Log: `F:\cc-wt\merge-api-full.log`.
- Merged API on 8092, database `coaching_center_merge` (a copy of the sample). Flyway applied V113 on start (`lms category parent`, success).
- Web on 3100 (not 3000: the port was held by another project, which was stopped on your go). `WEB_ORIGIN` set to 3100 on the API.
- Scratch data changes (in `coaching_center_merge` only, never the sample):
  - Category tree Law › Bar exam › Written (created through the staff API).
  - Course "Walkthrough course 38557" moved to Written, and "Walkthrough course 44593" set to free. Both changed in the stored draft and in the column.
  - Student 2's name set to `=SUM(1)` for the formula-guard check.
- Accounts: Master Admin (from `.env`), `staff1` (System Admin), `instructor1`, `student1`. Sample password for the others.

## Results

| Check | Result | Evidence / note |
|---|---|---|
| X1 live board: 4 tabs, Rank column, 200 rows | PASS | `X1-live-board-desktop.png` |
| X2 ranks start at 1 and never go back | PASS | |
| X1c switching to Retaken drops Rank; URL keeps `view=retaken` | PASS | Header read came back empty after the in-page switch, so the Rank check there is weak. Fresh-load check X4 covers the columns. |
| X4 retaken shows the live result beside the retake | PASS | `X4-retaken-qa-mcq1-desktop.png` |
| X6 unreleased written row: "Awaiting result", no rank, no score | PASS | `X6-written-live-desktop.png` |
| X6b passed and failed lists: no Rank, no awaiting rows | PASS | |
| X8a live board CSV: BOM, header block, 207 lines (200 rows) | PASS | |
| X8b written passed PDF: opens as PDF, Bangla name renders | PASS | Rendered with pdf.js: `render-X8-written-passed-p1.png`. The name `সুমন আহমেদ` is drawn correctly. The extracted text layer shows `আহƎমদ`, which is an extraction artefact, not what is drawn. |
| X9 practice exam (150 rows) PDF: 5 pages, ranks with ties (1, 1 … 11) | PASS | `render-X9-practice-live-p1.png`. Header repeats (page 1 checked; later pages not drawn). |
| X10 formula guard: `=SUM(1)` in CSV is escaped to `'=SUM(1)` | PASS | |
| X11 audit: one row per download with view and format; JSON read adds none | PASS | SQL on `audit_log`: 15 rows, `LIVE_EXAM_LEADERBOARD_EXPORTED`, metadata `{view, format}` |
| X12 double click gives one download | PASS | |
| X13 instructor (assigned exam, Written QA1): no tabs, no download buttons | PASS | Only the table shows. An unassigned exam shows nothing; that is existing behaviour. |
| X14 student board: no tabs or download buttons | PASS (weak) | Page loads with no admin controls. The board content was not checked, since student1 has no row in this exam. |
| X15 staff leaderboard at 390 px: no horizontal scroll | PASS | `X15-written-live-phone.png` |
| X3 (ties share rank) | PASS | seen in the X9 PDF and the live board |
| X5 failed-to-submit row, X7 empty and upcoming exam | NOT RUN | Not present in the scratch copy's data. |
| C2 staff course tree: indentation, arrows, Remove disabled | PASS | `C2-staff-categories-desktop-raw.png`, `C2-staff-categories-phone.png` |
| C3 cycle refused (Law under its own grandchild, and under itself) | PASS | API **409** (plan said 400; 409 is the code used). Message is a key, `courses.errors.categoryCycle`. |
| C4 rename without parentId keeps the parent | PASS | API |
| C5 delete with children refused; delete with a course refused | PASS | API 409 (`categoryHasChildren`, `categoryInUse`). |
| C6 reorder among siblings only; C7 publish path; C8 instructor access | NOT RUN | |
| C9 courses door: top-level cards, no old pill row | PASS | `C9-courses-door-desktop.png` |
| C9m same at 390 px, no horizontal scroll | PASS | `C9-courses-door-phone.png` |
| C10 Law page: subcategory card; switch on shows the course in Written | PASS | `C10-law-switch-on.png`. Before the draft fix it was empty (see note 1). |
| C11 breadcrumbs: Written → Bar exam → Law; Back works | PASS | |
| C12 Free tab filters; the tab stays in the URL and survives reload | PASS | URL uses `view=FREE` (upper case). It works, but the other tabs' value case should be checked. |
| C13 search shows course cards; no match shows the empty message | PASS | |
| C14 course page breadcrumbs show Home › Courses › Law › Bar exam › Written › course | PASS | |
| C15 unknown category id: HTTP 200, no crash | PASS (weak) | Page content not read. |
| C16 landing "Our courses" heading present | PARTIAL | The "See all" link was not clicked. |

## Notes

1. **Setup mistake, not an app bug.** The first run showed Law and the Free tab empty. I had changed the course's category and price columns only. The catalogue reads the stored draft (`live_draft`), so I copied the two values into the draft too. The real staff path is a publish, which was not exercised here.
2. **Status code.** Refusals return 409 (Conflict). The plan said 400. Recommend keeping 409 and fixing the plan.
3. **Message keys.** The refusal messages arrive as keys (`courses.errors.categoryCycle`). The staff screen is expected to translate them; the translated text was not seen on screen here. Check it in Shahriar's pass.
4. **Retaken header.** The in-page tab switch read an empty header list (X1c). Not investigated further.

## Not covered by this run

- Full web test suite, type-check, lint, the OpenAPI check and the production build (plan section 4 and 5.2 steps 2 to 4). The full API suite is the only full suite that ran.
- The regression sweep R1 to R3 (not requested).
- Bangla pass of the course pages and the leaderboard tabs.
- Shahriar's real-screen pass (plan section 8).

## Files

Evidence: `F:\cc-wt\merge-browser-evidence\` (screenshots, downloaded CSV and PDF files, `results.json`). Renders: `render-X8-written-passed-p1.png`, `render-X9-practice-live-p1.png`.
