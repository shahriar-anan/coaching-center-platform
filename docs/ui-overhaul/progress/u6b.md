# u6b: progress
## Done
- Step 1, batch A (commit 6e1309a4): course-category-picker (search result row, tint + rowBar), course-category-tree (expand toggle, icon kind c), grant-page (student result row, tint + rowBar), item-dialog (exam pick row: rowBarOn when picked, rowBar otherwise, tint), add-exams-dialog (remove-pick icon button, kind c)
- Step 1, batch B (commit d9d70fdc): category-tree (expand toggle, kind c), exam-details-fields (instructor pick row, rowBarOn when picked), exam-schedule-fields (mode toggle, kind d: Check icon when chosen, no tint on the chosen one), module-exams (move up/down icon buttons, kind c, tint only while enabled), section-block (mobile fold text button, kind b plain text), exam-group (group accordion toggle, kind c)

## Button list (step 1)
- course-category-picker.tsx: search result row (list row) -> fx-transition, fx.tint, fx.rowBar (not while disabled)
- course-category-tree.tsx: expand/collapse toggle (icon) -> fx-transition, fx.tint, fx.pressIcon
- grant-page.tsx: student result row (picker row) -> fx-transition, fx.tint, fx.rowBar
- item-dialog.tsx: exam pick row (picker row, selected via aria-pressed-like colour) -> fx-transition, fx.tint, fx.rowBar; selected row uses fx.rowBarOn as its second cue
- add-exams-dialog.tsx: remove-pick X button (icon) -> fx-transition, fx.tint, fx.pressIcon
- category-tree.tsx: expand/collapse toggle (icon) -> fx-transition, fx.tint, fx.pressIcon
- exam-details-fields.tsx: instructor directory row (picker row) -> transition-colors swapped for fx-transition, fx.tint, fx.rowBar; picked row fx.rowBarOn
- exam-schedule-fields.tsx: LIVE / PRACTICE mode buttons (chip, kind d) -> fx-transition, fx.press, fx.tint on the unchosen one only; Check icon (size-4) before the label when chosen
- module-exams.tsx: move up / move down arrows (icon) -> fx-transition, fx.tint (only while enabled), fx.pressIcon
- section-block.tsx: mobile fold/unfold text button (kind b, plain text) -> fx-transition, fx.tint, fx.press
- exam-group.tsx: group accordion toggle (icon) -> fx-transition, fx.tint, fx.pressIcon
- Step 1, batch C: finance-chart legend chips (kind d: Check when on, tint, press); finance-entries-page stream chips (kind d: Check when on, tint, press); comment-snippets snippet and delete text buttons (kind b: tint, press); notice-board-page notice rows (list row: tint, rowBar); routine-preview inline-edit cells (kind b: tint and press, only while enabled)
- finance-chart.tsx legend chip: `aria-pressed` styling (bg-bg) is kept; fx.tint beside it sets the same background on hover, as in the note below.

- Step 1, batch D: send-back-dialog (reason chips: Check when chosen, tint on the others, press); pay-people-page (role chips and the owing chip: Check when chosen, tint on the others, press); question-page (navigator rows: rowBarOn when open, tint and rowBar otherwise); review-row ("Show more" text button, kind b: tint, press); student-picker (remove icon button, kind c, tint only while not busy); target-picker (result rows, tint and rowBar, not on held rows; transition-colors swapped for fx-transition)
- Step 1, sweep of buttons: 26 raw buttons in 22 files. Not changed: staff-profile-menu trigger (already has fx.press, kind a) and staff-sidebar accordion button (already has fx-transition from ROW and the icon slide from U5, kind a; no tint or rowBar added, as the orchestrator asked).
- Step 2 (strays): no `#hex` values and no `dark:` in any owned file; no Tailwind palette colours or rgb()/hsl() either. Nothing to change. The chart SOURCE_COLOR values in finance-chart and finance-entries-page are imported from finance-theme and were not touched.

## Not done / doubts
- Rows and buttons that already have `hover:bg-bg`, `hover:bg-field`, `hover:bg-text/[0.06]`, `hover:bg-card`, or `aria-pressed:bg-bg` keep those classes (rule 2: never remove). Where fx.tint is added beside them, both set the background on hover, so the one later in the CSS wins. Left as is; the hover result is the same tint family in every case.
- Single-select target-picker rows (`aria-checked:bg-accent/10`): aria-checked there marks the keyboard focus row, not a chosen item (the chosen line replaces the list). So no second selection cue was added to those rows.
- finance-chart legend chip: "on" now shows a Check icon; "off" keeps its line-through and dimmed swatch.
- Chips changed to `inline-flex` (gap for the Check icon) add the icon's width when chosen, so the label moves a few pixels when a chip is chosen. This is the second cue the brief asks for.
- Not run: tests, builds, dev servers (as instructed). Not seen in a browser.

## Needs orchestrator
- (none)

## Callers left alone (class clashes)
- None of the touched elements is a shared component, so no caller check was needed. The local `hover:bg-*` clashes are listed above.
