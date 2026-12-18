# Browser verification report (Playwright, 18 Dec 2026)

Integration branch `feat/client-ui-dec`, sample DB, API 8092 and web 3000 from this worktree. Screenshots in `shots/v/`.

## Passed
V-01..V-17, V-19..V-40 (see PLAN.md §V for each row), plus signed-out and student regression sweeps (18 pages x 2 widths).
Highlights: homepage order and centred titles, no tab bar, left drawer menu, Blog & Case Study, +100 likes/views with real counting,
post-page share links, writer name, Question Paper tab (409 while open, 401/404 guards), MCQ review colours, full screen at 80% (desktop),
admin sidebar headings, prep-tracks editor (max 4, validation, live preview, Bangla, save/restore, Master Admin only).

## Found and fixed
- Footer hidden behind the fixed action bar on phone exam/course detail pages (tab bar removal): `data-sticky-bar` added to `ActionBar`.
- White on solid green below 4.5:1: light `#1f7a35`, dark `#237a36`.

## Open
- F-02: admin sidebar headings are 13 px, the same as the items; client said "too small". Needs a design choice.
- E-01: prep-tracks link switches only have aria-labels, no visible text.
- E-02: prep-tracks "Points" inputs are narrow (89 px); preview cramped.
- N-01: harmless 404 refetch after deleting a blog post. N-03: Title Case pending (Wave G).
- N-04: exam-level "Full marks" and "Wrong answer" lines remain (exam info, not per question).
- N-05: `/my-question-pdf` may serve the full-quality file until a viewing copy exists. Decision needed.
- D-6: phone full-screen PDF pinch zoom not fixed (see W0-PDF-ZOOM.md); needs a real device.
- Pre-existing: `/offline-activities?tab=mine` logs a 404 from `/me/admission` for a student with no admission; lint error in `my-exams-page.tsx`.

## Not checked
Dark and Bangla variants of V-02/04/21/28/29, phone views of the sitting/result pages and the editor, V-18, V-33 at 768 px/dark,
staff-page regression sweep, post-Wave-G pass (V4).

## Round 2 checks (18 Dec 2026, evening)
Sample DB, Playwright, from `F:\cc-wt\cui-main`.

| Area | Result |
|---|---|
| Contrast and icon audit, 20 admin pages, light and dark | One finding (tab count badges in dark mode, 2.13:1); fixed with `text-on-warn`. Not re-run after the fix. |
| Student pages, 390 px, Bangla, dark, reduced motion | No horizontal overflow on `/`, `/packages`, `/blog`, `/materials`, `/courses`, `/exams`. "How to Start" shows all three steps at once with reduced motion. |
| Upload progress (staff package routine PDF, 6 MB, throttled to 600 KB/s) | Percentage rose 15, 29, 45, 61, 78, 93, then the bar went away. The other upload forms are wired the same way but each was not exercised. |
| PDF pinch (CDP touch events, 390 px) | A two-finger spread zoomed to 300% about the fingers' midpoint and scrolled to keep the spot; a one-finger drag scrolled natively. Emulation only. |
| Retake panel (API response faked, light, dark, 390 px) | Ask, pending and declined states render; no overflow. The real request and the `RETAKE_REQUESTED` notice were **not** run: no student in the sample DB can ask. |
| Exam tabs | Hidden on short lists, horizontal row on desktop, four equal segments on a phone. A list of more than four exams was not available to check. |
| Prep-tracks editor | Link switches show words; points inputs are 401 px beside the preview. |
| Admin rail wordmark | Checked in light (dark captured); fine. |

Still not checked: Bangla on the retake panel and category header, dark mode of the exam tabs, the notice list row for the new notice kinds.

