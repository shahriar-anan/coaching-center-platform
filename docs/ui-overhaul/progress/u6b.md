# u6b: progress
## Done
- Step 1, batch A: course-category-picker (search result row, tint + rowBar), course-category-tree (expand toggle, icon kind c), grant-page (student result row, tint + rowBar), item-dialog (exam pick row: rowBarOn when picked, rowBar otherwise, tint), add-exams-dialog (remove-pick icon button, kind c)

## Button list (step 1)
- course-category-picker.tsx: search result row (list row) -> fx-transition, fx.tint, fx.rowBar (not while disabled)
- course-category-tree.tsx: expand/collapse toggle (icon) -> fx-transition, fx.tint, fx.pressIcon
- grant-page.tsx: student result row (picker row) -> fx-transition, fx.tint, fx.rowBar
- item-dialog.tsx: exam pick row (picker row, selected via aria-pressed-like colour) -> fx-transition, fx.tint, fx.rowBar; selected row uses fx.rowBarOn as its second cue
- add-exams-dialog.tsx: remove-pick X button (icon) -> fx-transition, fx.tint, fx.pressIcon

## Not done / doubts
- Rows and buttons that already have `hover:bg-bg`, `hover:bg-field`, `hover:bg-text/[0.06]` or similar keep those classes (rule 2: never remove). Where fx.tint is added beside them, both set the background on hover, so the one later in the CSS wins. Left as is.

## Needs orchestrator
- (none yet)

## Callers left alone (class clashes)
- (none yet)
