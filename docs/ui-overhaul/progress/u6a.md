# u6a: progress
## Done
- Step 1, batch 1 (payments, notices, course-page, course-routine, learn-page): commit 1376dcd9.
- Step 1, batch 2 (notice-photos, admission-form, announcement-card, offline-purchases, home-page, purchase-sheet): see per-button list below.

## Per-button list (step 1)
- `account/payments/page.tsx` summary "pending" cell (plain, has own `hover:bg-bg`): (b) fx-transition, fx.press. No tint, as it has its own hover background.
- `notices/page.tsx` "read announcement" button (ACTION text link style): (b) plain text, fx-transition, fx.tint, fx.press.
- `notices/page.tsx` "mark read" button (ACTION text link style): (b) plain text, fx-transition, fx.tint, fx.press.
- `lms/student/course-page.tsx` favourite heart (icon-only): (c) fx-transition (swapped for `transition`), fx.tint, fx.pressIcon.
- `lms/student/course-routine.tsx` "show earlier" toggle (plain text): (b) fx-transition, fx.tint, fx.press.
- `lms/student/learn-page.tsx` file row button (has own `hover:bg-bg`): fx-transition, fx.press.

- `notice-board/notice-photos.tsx` photo overlay button: (e) fx-transition (swapped for transition-colors), fx:hover:opacity-90, fx.press.
- `student/admission/admission-form.tsx` gender chips: (d) fx-transition (swapped), fx.tint on unselected only, fx.press; selected gets a `Check` icon (size-4) as the second cue. Added inline-flex centring for the icon.
- `student/announcements/announcement-card.tsx` "read more" toggle (plain text): (b) fx-transition, fx.tint, fx.press.
- `student/catalog/offline-purchases.tsx` "view payments" (outlined, already has hover:border-accent): (b) fx-transition (swapped), fx.tint, fx.press. fx.borderAccent not added: the button already turns its border accent on hover.
- `student/home/home-page.tsx` dismiss "×" (icon-like): (c) fx-transition, fx.tint, fx.pressIcon; added rounded-full so the tint is round.
- `student/purchase/purchase-sheet.tsx` "switch to module" (plain text): (b) fx-transition, fx.tint, fx.press.

Already effects, left alone (kind a):
- `lms/student/course-category-courses.tsx` chip, `student/catalog/exam-view-tabs.tsx` tab, `student/catalog/type-filter.tsx` filter, `student/landing/categories.tsx` segment: all use `segmentClasses()` from `ui/segmented-control.tsx`, which already has fx.press and fx.tint.
- `student/catalog/favourite-button.tsx` (both buttons): fx.pressIcon already.
- `shell/pills.tsx` (both buttons): fx.pressIcon, hover:bg-bg already; no tint added.
- `student/home/home-page.tsx` category link cards are links, not buttons; nothing to do there.

## Not done / doubts
- Segmented chips (course-category-courses, exam-view-tabs, type-filter, categories) use `segmentClasses` (not my file). Their selected look is colour only (bg-action) plus a shadow, so there is no second cue. See Needs orchestrator.

## Needs orchestrator
- `web/src/components/ui/segmented-control.tsx` (`segmentClasses`): the selected chip is colour only. Brief step 1(d) asks for a second cue such as a Check icon before the label. Not my file, so not changed.

## Callers left alone (class clashes)
- (none yet)
