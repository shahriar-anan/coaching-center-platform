# U4a: catalog lists and cards (wave 3)

The pages where students browse and pick: package, course and batch cards, exam rows, the door pages and the list pages. Follow PATTERNS.md exactly. The orchestrator writes the answers to D1 and D3 at the top of your progress file; **build to them.**

## Files you own

- **Cards:**
  - `web/src/components/ui/package/package-card.tsx`, `package-cover.tsx`
  - `web/src/components/ui/purchase/product-card.tsx`
  - `web/src/components/lms/student/course-card.tsx`
  - `web/src/components/lms/shared/lms-common.tsx`: only `CourseCover` and what it uses
  - `web/src/components/public-admission/batch-card.tsx`
- **Lists and doors:**
  - `web/src/components/lms/student/courses-door-page.tsx`, `course-category-page.tsx`, `course-category-courses.tsx`, `my-courses-page.tsx`
  - `web/src/components/student/catalog/`: `category-exams.tsx`, `door-page.tsx`, `door-actions.tsx`, `door-discovery.tsx`, `exams-door-page.tsx`, `exam-packages.tsx`, `exam-row.tsx`, `exam-view-tabs.tsx`, `favourites-page.tsx`, `my-exams-page.tsx`, `owned-card.tsx`, `packages-page.tsx`, `status-pill.tsx`, `type-filter.tsx`, `bundle-selection.tsx`
  - `web/src/components/public-admission/batches-page.tsx`, `offline-activities-page.tsx`
  - `web/src/components/student/landing/categories.tsx`: only `TypeSwitch` and `HeroCategories`
- **Text:** `web/src/i18n/messages/en/catalog.ts` and `bn/catalog.ts` (new keys only)
- `docs/ui-overhaul/progress/u4a.md`

## Read first

- `docs/ui-overhaul/PATTERNS.md`
- `web/src/components/ui/fx.ts`, `ui/reveal.tsx`, `ui/page-header.tsx` (the `band` prop), `ui/segmented-control.tsx` (`segmentGroupClasses`, `segmentClasses`), `ui/card.tsx` (the `interactive` prop)
- Each file you own
- These tests, to see which classes they check (do not run or edit them): `web/tests/student-buy/exam-row.test.tsx`, `student-buy/category-exams.test.tsx`, `ws-p4/compact-wish-list.test.tsx`, `pur-fnd/access-badge.test.tsx`, `home/popular-half.test.tsx`

## Steps

1. **Package, product and course cards** (`package-card.tsx`, `product-card.tsx`, `course-card.tsx`). The same treatment for all three:
   - **The card's link:** add `group`, `fx-transition`, `fx.liftCard`, `fx.borderAccent` (with `border-transparent` at rest if it had no border), and `fx.press`.
   - **The cover frame:** `fx.zoomFrame`. The cover image: `fx.zoomImage`.
     - The covers are drawn by `package-cover.tsx` and `CourseCover` in `lms-common.tsx`. Add the classes there, on the frame and the `<img>` / `<Image>`.
     - If the cover is a drawn placeholder (no image), apply `fx.zoomImage` to its inner element.
   - **The title:** `fx-transition fx:group-hover:text-text-accent`.
   - **Badges on the cover:**
     - keep the existing ones;
     - add a "Free" badge where the price is 0 and none is shown yet, using the existing badge style in that file;
     - add no "Popular" badge (there is no data for it).
   - **D3a footer bar:** at the bottom of the card, a row with a top border showing "বিস্তারিত দেখুন" (new key `catalog.card.details`, en "View details") and an `ArrowRight` with `fx.arrowSlide`. It is text inside the same link, not a second link. **D3b:** stop here and write "Needs orchestrator: D3b" in progress; it needs a design talk.
   - **Prices:** if the price line is smaller than `text-card-title`, make it `text-card-title`. Keep any discount chip.
   - **`ease-out`:** the built-in `ease-out` used in `package-card` and `product-card` stays.
2. **Admission batch cards** (`batch-card.tsx`): the same lift, press and border effects as step 1, with no cover zoom unless the card has an image.
3. **Status stripes** (`exam-row.tsx`, `owned-card.tsx`, `my-exams-page.tsx`, `status-pill.tsx`).
   - **The stripe:** add `relative overflow-hidden` to the row and, as its first child, `<span aria-hidden="true" className={cn("absolute inset-y-0 start-0 w-1", stripe)} />`. `stripe` is picked from the row's status, which the file already works out (read how `status-pill.tsx` names the states):
     - **live or open:** `bg-accent`;
     - **upcoming:** `bg-border`;
     - **passed or done:** `bg-ok`;
     - **failed:** `bg-danger`;
     - **anything else:** no stripe.

     Write the class strings literally in a `const` map.
   - Pad the row's start by 4 px more (`ps-5` instead of `ps-4`, and so on) so the text does not touch the stripe. The stripe is a new element, so it is allowed without `fx:`; these rows are never inside the paper.
   - **The live state:** the status pill gets a dot: `<span className="size-2 rounded-full bg-accent fx:animate-pulse" />`. The status word stays.
   - **Clickable rows:** `fx-transition`, `fx.liftCard`, `fx.press`.
4. **Doors and category cards** (`door-page.tsx`, `exams-door-page.tsx`, `courses-door-page.tsx` `CategoryCard`, `landing/categories.tsx` `HeroCategories`):
   - the card link: `group fx-transition`, `fx.liftCard`, `fx.press`;
   - the icon tile: `fx-transition fx:group-hover:scale-108 fx:group-hover:bg-accent/20`;
   - any arrow: `fx.arrowSlide`.
5. **Filters.** Move the hand-made switches onto `segmentGroupClasses` / `segmentClasses(active)` from `segmented-control.tsx`: `TypeSwitch` (`landing/categories.tsx`), `type-filter.tsx`, `exam-view-tabs.tsx`, and the switch in `course-category-courses.tsx`.
   - Keep each one's markup and ARIA: `role`, `aria-pressed` or `aria-selected`. Only the class strings change.
   - If one is a Radix Tabs list, leave it on `Tabs` and note it.
   - Before you change a class string, read the tests named above. If a test checks a class you would remove, keep that class too.
6. **List pages.**
   - **Header band:** `PageHeader band` on `packages-page`, `courses-door-page`, `exams-door-page`, `door-page` (the door's own page only, not the category page), `favourites-page`, `my-exams-page`, `my-courses-page` and `batches-page`.
   - **Reveal:** wrap each grid's or list's items in `<Reveal index={i}>`, or use `useReveal` on each item, so they rise in as they scroll into view. Not on the first two rows of the first screen: give `index` and let `Reveal` cap it. Never wrap a list of more than 60 items.
   - **D1a category list** on `/packages` and `/courses`, from `lg` up:
     - a two-column layout: a 15 rem category list on the start side, the grid beside it (`lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-6`);
     - `/packages`: the top-level categories from `useCategoryTree(filter.examType)`, as links that set `?category=` through the page's existing `update(...)`;
     - `/courses`: `useLmsCategories()`, top level only, linking to each course category page;
     - an "All" entry first;
     - the current entry gets `fx.rowBarOn` and `aria-current="true"`, the others `fx.rowBar fx.tint`;
     - below `lg`, the list is hidden (the existing filters stay);
     - **D1b:** skip the list, and add nothing.
   - The shell widens these pages (U3). You only build the inner layout.

## Text

New keys go only in `catalog.ts`: `catalog.card.details`, `catalog.card.free` (if no "free" key exists yet; search first), and `catalog.list.categories`, `catalog.list.all` for the category list. Bangla: বিস্তারিত দেখুন, ফ্রি, ক্যাটাগরি, সব.

## Done when

- Each step passes `npx tsc --noEmit -p .` and eslint on your files.
- Each step is committed, and the progress file is up to date, including every caller you left alone for a class clash.
