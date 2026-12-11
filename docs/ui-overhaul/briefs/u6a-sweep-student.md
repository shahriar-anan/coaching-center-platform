# U6a: sweep of hand-made buttons and fixed colours, student side (wave 4)

After waves 2 and 3, most of the site uses shared components that already have effects. A few places still draw their own `<button>`. This brief gives those buttons matching effects, and removes the last fixed colours on the student side. Follow PATTERNS.md exactly.

## Files you own

The raw-button files on the student side:
- `web/src/app/(site)/account/payments/page.tsx`
- `web/src/app/(site)/notices/page.tsx`
- `web/src/components/lms/student/course-category-courses.tsx`, `course-page.tsx`, `course-routine.tsx`, `learn-page.tsx`
- `web/src/components/notice-board/notice-photos.tsx`
- `web/src/components/shell/pills.tsx`
- `web/src/components/student/admission/admission-form.tsx`
- `web/src/components/student/announcements/announcement-card.tsx`
- `web/src/components/student/catalog/exam-view-tabs.tsx`, `favourite-button.tsx`, `offline-purchases.tsx`, `type-filter.tsx`
- `web/src/components/student/home/home-page.tsx`
- `web/src/components/student/landing/categories.tsx`
- `web/src/components/student/purchase/purchase-sheet.tsx`

And for colours:
- `web/src/components/student/landing/numbers.tsx`

Plus `docs/ui-overhaul/progress/u6a.md`.

## Read first

- `docs/ui-overhaul/PATTERNS.md`, `web/src/components/ui/fx.ts`, `web/src/components/ui/button.tsx`, `ui/icon-button.tsx`
- Each file you own

## Steps

1. **Raw buttons.** For each `<button>` in your files, decide which kind it is, and record each button and your choice in the progress file:
   - **(a) Already has effects** from wave 3 (look for `fx`): leave it.
   - **(b) A text button that looks like a normal button** (filled or outlined, padded): add `fx-transition` and, by its look:
     - filled: `fx.liftButton`, `fx.press`;
     - outlined: `fx.borderAccent`, `fx.tint`, `fx.press`;
     - plain text: `fx.tint`, `fx.press`.

     **Do not replace it with `Button`.** That changes its markup and can break tests.
   - **(c) An icon-only button:** `fx-transition`, `fx.tint`, `fx.pressIcon`.
   - **(d) A chip or toggle** (selected or not): `fx-transition`, `fx.tint`, `fx.press`. If its selected look is colour only, add a second cue (a `Check` icon of `size-4` before the label when selected).
   - **(e) A clickable photo or thumbnail** (`notice-photos.tsx`): `fx-transition`, `fx:hover:opacity-90`, `fx.press`.
2. **Fixed colours** (`numbers.tsx`). Replace each hex colour with the closest theme class:
   - the navy: `bg-band` / `text-on-band`;
   - the gold: `text-accent` / `bg-accent`;
   - white text on navy: `text-on-band`;
   - greys: `text-muted`, `border-border`.

   The layout stays (it belongs to the later homepage work). If a colour has no close theme class, leave it and list it.
3. **Check for strays.** Search your files for `#[0-9a-fA-F]{3,6}` and for `dark:`. Report what is left and why.

## Done when

- Each step passes `npx tsc --noEmit -p .` and eslint on your files.
- Each step is committed, and the progress file has the per-button list.
