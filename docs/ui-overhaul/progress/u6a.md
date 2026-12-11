# u6a: progress
## Done
- Step 1, batch 1 (payments, notices, course-page, course-routine, learn-page): see per-button list below.

## Per-button list (step 1)
- `account/payments/page.tsx` summary "pending" cell (plain, has own `hover:bg-bg`): (b) fx-transition, fx.press. No tint, as it has its own hover background.
- `notices/page.tsx` "read announcement" button (ACTION text link style): (b) plain text, fx-transition, fx.tint, fx.press.
- `notices/page.tsx` "mark read" button (ACTION text link style): (b) plain text, fx-transition, fx.tint, fx.press.
- `lms/student/course-page.tsx` favourite heart (icon-only): (c) fx-transition (swapped for `transition`), fx.tint, fx.pressIcon.
- `lms/student/course-routine.tsx` "show earlier" toggle (plain text): (b) fx-transition, fx.tint, fx.press.
- `lms/student/learn-page.tsx` file row button (has own `hover:bg-bg`): fx-transition, fx.press.

## Not done / doubts
- (none yet)

## Needs orchestrator
- (none yet)

## Callers left alone (class clashes)
- (none yet)
