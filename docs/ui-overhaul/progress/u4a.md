# U4A: progress

## Decisions (Shahriar, 11 Dec 2026; recorded by the orchestrator)
- D1 (a): list pages (/packages, /courses, /mcq, /written, /exams and course category pages) get the 1024 px column from desktop width up, with a category list beside the grid on /packages and /courses.
- D2 (a): hide Publications, Blog, Media and Resources from the menus and footer (the pages stay).
- D3 (a): cards stay one link, with a "বিস্তারিত দেখুন →" footer bar inside the link.
- D4 (a): footer rebuilt in the theme navy (bg-band), same content.
- D5 (b): header link row with the Exams and Courses panels shown on "/" and, for visitors who are not signed in, on every student page except the sitting page, from xl up.
- D7 (a): the paper on preview and result review is calm (already done in wave 1).

## Done
- Step 1: package, product and course cards: lift, press and accent border on the link; the cover frame zooms (`fx.zoomFrame` in `package-cover.tsx` and `CourseCover`, `fx.zoomImage` on the image and the drawn placeholder); title turns accent on hover; Free badge on a free package or course cover (reuses `catalog.price.free`); details footer bar inside the link with `catalog.card.details` (commit acfd241f)
- Step 2: admission batch card: the same lift, press and border; title hover; fee line is now `text-card-title`; details bar (commit 8191281e)
- Step 3: catalog exam rows (`CatalogExamRow` in `exam-row.tsx`): start stripe by phase (LIVE accent; UPCOMING and UNANNOUNCED border colour; ENDED and PRACTICE none), `overflow-hidden`, padding `ps-5 pe-4` (the start pad is 4 px more), `fx-transition` in place of `transition-colors`, lift and press (commit 0816a075)
- Step 4: `exams-door-page.tsx` (card link lift, press, `fx-transition`; icon tile zooms to 108 % and takes an accent tint on hover); `HeroCategories` links in `landing/categories.tsx` (lift and press, `group`). No change to `door-page.tsx` or `courses-door-page.tsx`: their `CategoryCard` is `ui/card.tsx` `Card`, which already has the lift, press, border and arrow slide. (this commit)
- Step 5: `TypeSwitch` (landing), `TypeFilter` (`type-filter.tsx`), `ExamViewTabs` and `CourseViewTabs` (`course-category-courses.tsx`) now use `segmentGroupClasses` and `segmentClasses(active)`. The markup, `role` and `aria-pressed` are unchanged. The old `min-h-9` on the tabs becomes `min-h-11` (44 px touch target). The `lg:` stacking overrides stay. The `role="switch"` checkbox in `course-category-courses.tsx` is a real switch, not a segmented one, so it is left alone. (this commit)

## Not done / doubts
- D3b: not built (D3a was chosen). Needs orchestrator: D3b
- Product card has no cover, so no Free badge there; a product priced 0 still shows the formatted amount.
- Package and course price lines: the amount inside `PriceLine` is `text-body` (16 px), smaller than `text-card-title` (17 px). Changing it needs `price-line.tsx`, which I do not own.
- Batch cover (`batch-parts.tsx`) has no zoom: the file is not mine. The brief says zoom only with an image.
- `catalog.card.free` was not added: `catalog.price.free` already says Free / বিনামূল্যে, so it is reused.
- Pill already draws a pulsing dot when `pulse` is set (the LIVE phase does), so the brief's extra dot in step 3 would double it. I relied on `pulse` and did not add a second dot.
- Step 3 stripes: `owned-card.tsx` and `my-exams-page.tsx` show access (lifetime, until, expired), not a status, so they get no stripe. `ExamRow` and `PackageExamCard` in `exam-row.tsx` carry no status either. The student `ExamStatusPill` in `status-pill.tsx` has no caller, so `status-pill.tsx` is unchanged. ENDED phases get no stripe (the window closed, which is not "passed or done").
- `HeroCategories` has no icon tile or arrow of its own: the icon is `DoorIcon` (`student/door-icon.tsx`, not mine). Nothing to zoom there.
- The `ExamCategoryCard` in `landing/categories.tsx` is not in my brief, so it is unchanged (it still uses `transition duration-300`).

## Needs orchestrator
- D3b (see above)
- `web/src/components/student/catalog/price-line.tsx`: the amount size (`text-body`) for the card price lines.

## Callers left alone (class clashes)
