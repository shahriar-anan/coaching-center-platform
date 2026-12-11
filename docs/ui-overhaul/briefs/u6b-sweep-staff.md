# U6b: sweep of hand-made buttons, admin side (wave 4)

The admin side's own `<button>`s get effects that match the shared ones, toned down for the admin panel. Follow PATTERNS.md exactly.

## Files you own

- `web/src/components/lms/staff/course-category-picker.tsx`, `course-category-tree.tsx`, `grant-page.tsx`, `item-dialog.tsx`
- `web/src/components/shell/staff-profile-menu.tsx`, `staff-sidebar.tsx`: only buttons that U5 left without effects
- `web/src/components/staff/catalog/add-exams-dialog.tsx`, `category-tree.tsx`, `exam-details-fields.tsx`, `exam-schedule-fields.tsx`, `module-exams.tsx`, `section-block.tsx`
- `web/src/components/staff/exams/exam-group.tsx`
- `web/src/components/staff/finance/finance-chart.tsx`, `finance-entries-page.tsx`
- `web/src/components/staff/marking/comment-snippets.tsx`
- `web/src/components/staff/notice-board/notice-board-page.tsx`
- `web/src/components/staff/offline/routine-preview.tsx`, `send-back-dialog.tsx`
- `web/src/components/staff/pay/pay-people-page.tsx`
- `web/src/components/staff/questions/question-page.tsx`
- `web/src/components/staff/reviews/review-row.tsx`
- `web/src/components/staff/student-picker.tsx`, `target-picker.tsx`
- `docs/ui-overhaul/progress/u6b.md`

## Read first

- `docs/ui-overhaul/PATTERNS.md`, `web/src/components/ui/fx.ts`
- Each file you own

## Steps

1. **Raw buttons.** The same kinds (a) to (e) as in `briefs/u6a-sweep-student.md` step 1. Read that step and use the same class choices, with two changes for the admin panel:
   - **no lift on anything:** leave out `fx.liftButton` and `fx.liftCard`;
   - tree rows and list rows that are buttons (category trees, pickers): `fx.tint` and `fx.rowBar` only.

   Record each button and its kind in the progress file.
2. **Check for strays.** Search your files for `#[0-9a-fA-F]{3,6}` and `dark:`, and report what is left. Do not change colours inside the charts.

## Done when

- Each step passes `npx tsc --noEmit -p .` and eslint on your files.
- Each step is committed, and the progress file has the per-button list.
