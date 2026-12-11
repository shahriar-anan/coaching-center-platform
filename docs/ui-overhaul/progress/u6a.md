# u6a: progress
## Done
- Step 2: `student/landing/numbers.tsx` colours moved to theme classes (commit below).
- Step 3: stray check done (see Not done / doubts).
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
- numbers.tsx: the mentors figure (#3DAFFD, sky blue) has no close theme colour (the nearest, `action`, is navy). Left as `text-[#3DAFFD]` and listed below.
- numbers.tsx: the gold figure is now `text-accent` (#c8962e) on the pale card. That is about 2.5 to 3:1 contrast, a little under 3:1 for the 20 px figure. Brief asked for `text-accent`; `text-text-accent` (#7a5410) would be the safer choice if the orchestrator wants it.
- numbers.tsx: the coral figure is `text-danger` and the teal one `text-ok`; both are the closest theme colours, not exact matches.
- numbers.tsx: the box shadow (rgba) is now `shadow-elev-2`; the gradient is now `from-bg via-card to-bg` (grey, white, grey, all theme). The `dark:` variants were removed, because the theme variables already cover dark mode. Label `dark:text-muted` became `text-muted`.
- home-page.tsx (stray check): the eight `tone` pairs (rose, sky, blue, violet, indigo, amber, emerald, plus their `dark:` variants) at lines 87-94 are palette colours. No theme colour set covers seven hues, so they are left alone. Listed below.
- Segmented chips (course-category-courses, exam-view-tabs, type-filter, categories) use `segmentClasses` (not my file). Their selected look is colour only (bg-action) plus a shadow, so there is no second cue. See Needs orchestrator.

## Needs orchestrator
- `web/src/components/student/home/home-page.tsx` lines 87-94 (`tone` for the home tiles): palette colours with `dark:` variants (rose, sky, blue, violet, indigo, amber, emerald). Needs a decision on theme tokens for these hues; not changed (step 3 says report).
- `web/src/components/student/landing/numbers.tsx`: the mentors figure `text-[#3DAFFD]` has no close theme colour. Left as is. Needs a theme token for a sky blue, or accept navy.
- `web/src/components/ui/segmented-control.tsx` (`segmentClasses`): the selected chip is colour only. Brief step 1(d) asks for a second cue such as a Check icon before the label. Not my file, so not changed.

## Callers left alone (class clashes)
- None: no shared component was changed, so no caller needed a check.
