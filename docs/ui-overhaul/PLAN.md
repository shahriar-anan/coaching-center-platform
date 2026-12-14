# UI overhaul: plan (what is built)

Status: plan, revision 2, 11 December 2026. Nothing is built. Integration worktree `F:\cc-wt\ui-overhaul`, branch `feat/ui-overhaul`, cut from `demo/client-review` at `d519cedf`. Web only: no API change, no database change, no new npm package. No merge into `demo/client-review` and no release until Shahriar says go.

Files in this folder:
- **PLAN.md** (this file): what is built, and the decisions.
- **README.md**: how it is built. Agents, waves, worktrees, rules, merging and checks.
- **PATTERNS.md**: the code rules every agent follows, with ready-made class strings.
- **ORCHESTRATOR-STATUS.md**: where things stand; a new orchestrator session starts there.
- **briefs/**: one brief per agent, U1 to U6b.
- **progress/**: each agent's progress file.

**Goal (client, 11 Dec).** A better-looking site with clear effects when things are hovered, pressed and selected, across the whole web UI, plus structural changes where they help. The client's reference is dejureacademy.com.

**Out of scope:**
- **The exam paper.** It keeps exactly today's look and behaviour wherever it is shown: the sitting page, plus the paper on the exam preview page and in the result review (D7). See 1.3.
- **Trust sections.** Exam guide pages, Hall of Fame and toppers, and a teacher panel were dropped by Shahriar on 11 Dec.
- **The homepage's own sections** (`components/student/landing/*`). The client will send their changes separately; Stage 7 waits for them. Two exceptions: the homepage still gets the new header, footer and shared components, and two small parts of `landing/categories.tsx` change in Stage 4 (the type switch and the category cards).
- **The PDF viewer and the video player.**
- **API and database work.**

## Revision 2: what was corrected (11 Dec)

Checked against the code at `d519cedf`.

**Exam paper and the calm switch**
1. **The paper is not only on `/exam/<id>/sit`.** `result-page.tsx` renders `McqQuestion` for the answer review, and `exam-preview.tsx` shows the paper inline. The calm switch now also works on a wrapper element, not only on `<html>`, so those parts can be kept unchanged too (D7).
2. **Setting `data-calm` in an effect would show effects on the first paint.** The shell now also writes the attribute on its own `<div>` while rendering. `<html>` still gets it, for dialogs rendered outside the shell.

**Tailwind**
3. **Naming the easing `--ease-out` would override Tailwind's built-in `ease-out`.** `package-card` and `product-card` already use the built-in one. The new easing is called `ease-fx`.
4. **Transitions.** In Tailwind v4, `translate-*` and `scale-*` set the CSS `translate` and `scale` properties, not `transform`. So `transition-colors` and `transition-transform` do not animate them. A shared `fx-transition` utility now lists every property the effects use.
5. **`dark:` only matches an explicit dark choice.** It does not match "dark because the system is dark". New looks therefore use theme variables only, set in all six palette blocks of `globals.css`.
6. **`cn()` is plain `clsx`, with no tailwind-merge.** A class added inside a shared component cannot be overridden by a caller's `className` for the same property. PATTERNS.md says how to avoid clashes.

**Components that already exist or were missing**
7. **`ui/sheet.tsx` already exists** (a thin wrapper over Dialog). It stays as it is and gets the Dialog changes automatically. The new `Drawer` is separate.
8. **Components the first plan left out:**
   - shared: `ui/purchase/product-card`, `breadcrumbs`, `summary-strip`, `stars`, `copy-field`, `file-drop`, `section-nav`, `sticky-action-bar`, `not-found-state`, `offline-banner`;
   - pages: `public-admission/batch-card`, `announcement-card`, `review-card`, the notice-board list.

   All are now owned by one agent each.

**Header and page widths**
9. **The header's link row (`WideNav`) is shown only on `/`.** On other pages a visitor sees the logo and a "Menu" button, and a signed-in student sees the side menu. So drop-down panels inside `WideNav` would only appear on the homepage. D5 is reframed.
10. **Widths.** List pages already have a `max-w-5xl` main area with a 768 px inner column, and category pages already widen to `lg:max-w-5xl` with subcategories beside the list. D1 is reframed as "widen the inner column on more list pages", a change in `student-shell.tsx`.
11. **Sign-in pages sit in the 768 px column**, too narrow for a two-column layout. The shell agent (U3) widens it for the sign-in paths.

**Running and checking the work**
12. **The dev server cannot run on a second port.** The dev API accepts browser calls from port 3000 only.
13. **The worktree has no `.env.local` or `.env.development.local`.** It also needs a `node_modules` junction and `next dev --webpack` (the default compiler refuses the junction), and the flags `NEXT_PUBLIC_COURSES=1` and `NEXT_PUBLIC_OFFLINE_ADMISSION=1`. It runs against a scratch copy of the sample database, not the sample itself.
14. **Agents do not run `next build`.** The PC has about 4 GB of free RAM. Agents type-check and lint their own files; the orchestrator builds once per wave.
15. **Release flags.** The release build needs `COURSES=1` as well as `OFFLINE_ADMISSION=1`. The integration branch takes in `demo/client-review` by merge, not by rebase, because agent branches are merged into it.

---

## Waves and stages

| Wave | Stage | Agents (README section 4) | Needs first | Gate after |
|---|---|---|---|---|
| 0 | Setup, "before" screenshots | orchestrator | go, D7 | – |
| 1 | 1. Foundations | U1 (one agent, alone) | wave 0 | orchestrator build check |
| 2 | 2. Shared components | U2a, U2b, U2c in parallel | wave 1 merged | **Review 1** (Shahriar) |
| 3 | 3. Student shell; 4. Student pages; 5. Admin | U3, U4a, U4b, U4c, U5 (at most 3 at a time) | Review 1, D1–D5 | **Review 2** |
| 4 | 6. Sweep | U6a, U6b in parallel | wave 3 merged | orchestrator checks, then **Review 3** before any merge |
| later | 7. Homepage | to be planned | client's brief | separate review |

---

## Open decisions

Each must be answered before the wave named.

- **D7, the paper outside the sitting page (wave 1).** The result page's answer review and the exam preview show the paper.
  - Options: (a) keep them unchanged, like the sitting page; (b) let them take the new effects.
  - **Recommendation: (a).** The paper should look the same wherever a student sees it.
- **D1, width of list pages (wave 3).**
  - Today: list pages show a 768 px column inside a 1024 px area. Category pages (`/mcq/c/…`, `/written/c/…`) already use the full 1024 px on desktop, with the subcategories beside the list.
  - Options: (a) give `/packages`, `/courses`, `/mcq`, `/written`, `/exams` and the course category pages the same 1024 px from desktop width up, with a category list beside the grid; detail, account and result pages stay narrow. (b) Keep the 768 px column and put the categories in a filter row above the grid.
  - **Recommendation: (a).** It matches what category pages already do.
- **D2, the four "coming soon" menu items (wave 3).** Publications, Blog, Media and Resources open placeholder pages.
  - Options: (a) hide them from the menus and footer until the pages exist; (b) keep them, marked "Soon".
  - **Recommendation: (a)**, or (b) if the client wants them seen.
- **D3, card actions (wave 3).** Package and course cards are one big link today.
  - Options: (a) keep one link and add a visible "বিস্তারিত দেখুন →" bar at the foot of the card; (b) two real buttons ("এনরোল করি" and "বিস্তারিত দেখি"), and the card stops being a link.
  - **Recommendation: (a).** It is simpler for keyboards and screen readers, and looks the same.
- **D4, footer (wave 3).** Today's footer copies the old site, with fixed colours `#05325B` and `#0a2540`.
  - Options: (a) a new footer in the site's own navy that follows the theme, with the same content; (b) a light footer.
  - **Recommendation: (a).**
- **D5, header drop-down panels (wave 3).** `WideNav` (the header's link row) is only on `/` today.
  - Options: (a) panels only in the homepage header, from 1280 px up; (b) also show the link row, with its panels, to visitors on every student page from 1280 px up (signed-in students keep their side menu); (c) no panels.
  - Panel contents, if (a) or (b): "Exams" (MCQ and Written, each with its top categories) and "Courses" (course categories), from data the site already loads.
  - **Recommendation: (b).** On desktop a visitor on `/packages` sees only a "Menu" button today. The reference sites show their navigation on every page.
- **D6, announcement bar.** A thin offer bar above the header. **Recommendation:** not in this plan unless the client asks.

---

## Stage 0. Setup and "before" screenshots (orchestrator, wave 0)

Environment: README section 6. Screenshots go outside the repo, to `F:\cc-wt\ui-overhaul-shots\before\`. Take them in light and dark, at 390 px and 1366 px wide. If no browser tool is connected to the session, Shahriar takes them, or the stage is skipped and Review 1 compares against production.

Pages:
- `/`, `/login`, `/dashboard`, `/mcq`, one MCQ category, one exam detail page, **one sitting page** (sample student, an open exam), **one exam preview**, **one MCQ result with the answer review**;
- `/packages`, one package, `/courses`, one course, one course lesson;
- `/results`, `/account`, `/notices`, `/routine`, `/offline-activities`;
- `/staff`, `/staff/exams`, `/staff/students`, one admin form with a dialog open.

## Stage 1. Foundations (U1, wave 1)

Exact code is in `briefs/u1-foundations.md`. In short:

### 1.1 Theme variables (`globals.css`)
- **Shadows:** `--elev-0` to `--elev-3`, set in all six palette blocks (site and staff, each in light, system dark and dark). Site shadows are soft and tinted navy; admin shadows are flatter; dark mode uses faint shadows.
- **Utilities:** `shadow-elev-0` to `shadow-elev-3` through `@theme inline`. Easing `ease-fx` and `ease-fx-in-out`.
- **Speeds:** the standard Tailwind durations. Fast is 150 ms, normal 200 ms, slow 500 ms.

### 1.2 Animations of our own
- Keyframes and `animate-*` utilities: `fade-in`, `fade-out`, `rise-in`, `grow-in`, `slide-in-start`, `slide-in-end`, `slide-out-start`, `slide-out-end`, `slide-down`, `shimmer`, `pop`.
- They replace the dead `animate-in`, `fade-in` and `zoom-in-95` classes in `dialog.tsx` and `toast.tsx`. U2c makes that swap.
- **Utilities:** an `fx-transition` utility (every property the effects animate, 150 ms, `ease-fx`), and the scroll-reveal rules `[data-reveal]` and `[data-reveal].is-shown`.

### 1.3 Calm switch (keeps the paper unchanged)
- **The variant:** `@custom-variant fx (&:not(:where([data-calm], [data-calm] *)));`. Every new effect class is written `fx:…`. It applies only outside an element marked `data-calm`.
- **Sitting page:** `StudentShell` puts `data-calm` on its root `<div>` while the path matches `SITTING_PATH` (it is in the server HTML, so there is no flash). An effect also sets it on `<html>`, which covers Radix dialogs rendered outside the shell.
- **Preview and result review (D7a):** the paper parts of `exam-preview.tsx` and `result-page.tsx` are wrapped in `<div data-calm="">`.
- **Rule for shared components:** existing classes are never removed or changed. New looks are added beside them with `fx:`. The one exception is replacing `transition-colors` or `transition` with `fx-transition`; that adds properties, but nothing changes under calm because nothing moves there.

### 1.4 Shared effect classes (`components/ui/fx.ts`)
One file of named class strings (`fx.press`, `fx.liftCard`, `fx.rowBar`, `fx.menuPanel` and so on) that every agent imports, so all parts of the site move alike.

### 1.5 Reduced motion
The existing rule already sets every duration to 0.01 ms, so hover changes are instant rather than animated. Add: under reduced motion `[data-reveal]` is shown at once, so nothing stays hidden.

**Done when:** the variables, animations, `fx:`, `fx-transition` and `fx.ts` exist, and nothing visible has changed yet. The orchestrator runs `next build` and confirms that the built CSS contains `data-calm` selectors.

## Stage 2. Shared components (U2a, U2b, U2c; wave 2)

Every change is written with `fx:` or `fx.ts`, using theme variables only. "Selected" always has a non-colour cue too (a marker, weight or icon).

**U2a: buttons and cards**
- **Button.** Primary: `shadow-elev-1`, a 1 px rise and `shadow-elev-2` on hover, scales to .97 when pressed. Secondary: the border turns accent and the background tints. Ghost: a tint. Danger: a tinted background as well as the underline.
- **Button `trailingIcon` prop:** the icon slides 4 px towards the end on hover.
- **IconButton:** a tint, scales to .92 when pressed, and the icon turns accent.
- **Card:** link cards lift 4 px, the border turns accent and the chevron slides. A new `interactive` prop gives the same lift to cards that hold their own link. The rest shadow stays as it is.
- **ListCard and ListRow:** a hover tint, a 3 px accent bar that grows on the start edge, and the chevron slides.
- **SectionLabel:** a short accent bar before the title; "See all" gets a sliding arrow.
- **Pagination and Stepper:** Button effects; the current step pops once.
- **Stat and SummaryStrip:** an icon tile when an icon is given.
- **Badge and Pill:** a count pops when it changes from 0.
- **Stars:** the hovered star grows (interactive stars only).
- **CopyField:** the copy button gets IconButton effects, and the check mark pops.

**U2b: selection and input**
- **Tabs:**
  - underline style: the line grows from the centre on the selected tab, with a faint line on hover;
  - pill style: the selected pill fades in with `shadow-elev-1`.
- **SegmentedControl:** the same pill look, and it exports `segmentClasses` so hand-made switches can share it (moved in U4a).
- **Switch:** the knob slides with an overshoot ease.
- **Inputs** (`control.ts`, Field, TextInput, SearchInput, Select, Textarea, NumberInput, PasswordInput, DateTimeInput): the border darkens on hover; a soft accent halo while focused; the field label turns accent while the field has focus.
- **FileDrop:** an accent dashed border and a tint while a file is dragged over it.
- **Table:**
  - desktop: a hover tint on clickable rows with the start-edge bar;
  - phone row cards: pressed state;
  - header: a shadow once the table scrolls.
- **SectionNav:** the current-section marker slides between items.

**U2c: overlays and feedback**
- **Dialog:**
  - the overlay fades in with a light blur;
  - the panel grows in on desktop and rises from the bottom on phones, with matching exit animations;
  - the close button gets IconButton effects.
- **Sheet** follows automatically.
- **New `Drawer`** (`ui/drawer.tsx`, Radix Dialog): a full-height panel from the start or end edge.
- **New `ui/menu.ts`:** panel, item and separator classes for drop-down menus. Applied here to `row-menu.tsx` and `shortcuts-popover.tsx`; the shell menus are done by U3 and U5.
- **Toast:** slides in from the top with a deeper shadow. No exit animation and no countdown line: toasts are removed from state at once.
- **Skeleton:** a shimmer sweep instead of the pulse.
- **EmptyState, ErrorState and NotFoundState:** the icon in a tinted round tile, with a softer frame.
- **PageHeader:** an optional `band` prop, a full-width soft band behind the title and breadcrumbs. Off by default.
- **Breadcrumbs:** a hover underline on links.
- **StickyActionBar:** `shadow-elev-3` and a blurred background.
- **OfflineBanner:** slides down.
- **New `ui/reveal.tsx`:** a `useReveal()` hook and a `<Reveal>` wrapper (IntersectionObserver, reveals once, staggered by 60 ms within a list). For the student site only.

**Done when:** every component has hover, pressed, focus and selected states in both themes. The orchestrator builds, checks the sitting page against its "before" screenshot, then **Review 1**.

## Stage 3. Student header, menus, drawer, footer (U3, wave 3)

**Header** (`student-shell.tsx`):
- `shadow-elev-1` once the page scrolls, none at the top. Hide-on-scroll is kept.
- Top links (`StudentLinks`, `WideNav`): an underline grows from the centre on hover and stays under the current page, which also gets `aria-current`. No bold, because it would shift the row.
- The sign-in and sign-up pill uses the primary Button effects.

**Drop-down panels** (D5):
- "Exams" and "Courses" open full-width panels of category columns, built from `useCategoryTree("MCQ")`, `useCategoryTree("WRITTEN")` and `useLmsCategories()`. Each panel has a "See all" link.
- Radix Popover (already installed). Opens on click and with the keyboard; closes on Escape.
- `header.pin(true)` while a panel is open.
- With D5b, `WideNav` also shows for visitors on every student page from 1280 px up.

**Phone menus:**
- The signed-in student's bottom-sheet `Dialog` drawer and the visitor's `SiteMenu` drop-down below 1280 px both become the new `Drawer`, sliding in from the end edge.
- Contents: grouped items with icons, the current item marked, the language and theme switches at the bottom.
- Visitors also get sign-in and sign-up buttons at the top.
- Coming-soon items per D2.

**Side menu** (`student-sidebar.tsx`): a hover tint, the icon slides 2 px, and the current-page bar animates in. When the menu collapses, the labels fade.

**Tab bar** (`TabBar` in `student-shell.tsx`): an accent pill behind the current icon that animates in; a pressed state; the unread count pops.

**Widths** (`student-shell.tsx`):
- D1a: list paths get the 1024 px inner column from desktop width up.
- The sign-in paths get a 1024 px column from 1024 px up, for U4c's layout.

**Switches** (`pills.tsx`): IconButton effects; the theme icon turns when switched.

**Footer** (`site-footer.tsx`, D4):
- Rebuilt with theme variables: the site navy, darker in dark mode.
- Headings use the site's own type sizes.
- Links slide 2 px and turn gold on hover.
- Social icons sit in round tiles that fill with gold on hover.
- The payment logos become individual white chips, as `landing/steps.tsx` already shows them, replacing the 9561 px image.
- Same content and links. `#05325B` and `#0a2540` are gone.

## Stage 4. Student pages (U4a, U4b, U4c; wave 3)

**U4a: catalog lists and cards**
- **Package, product and course cards:**
  - lift with `shadow-elev-2`; the cover zooms to 1.05 inside its frame over 500 ms; the title turns accent;
  - badges on the cover: type, "Enrolled", "Free" when the price is 0;
  - a footer bar per D3.
- **Admission batch cards:** the same effects.
- **Exam rows, owned cards and my-exams rows:** a 4 px status stripe on the start edge, plus the status word:

  | Status | Stripe |
  |---|---|
  | live | accent, with a pulsing dot |
  | upcoming | muted |
  | passed | ok |
  | failed | danger |

  The row lifts on hover.
- **Doors** (`door-page`, `exams-door-page`, `courses-door-page`) **and `HeroCategories`:** the card lifts; the icon tile grows to 1.08 and turns a deeper tint; the arrow slides; pressed state.
- **List pages:**
  - PageHeader `band`;
  - filters on `SegmentedControl` or `segmentClasses`: `TypeSwitch` in `landing/categories.tsx`, `type-filter.tsx`, `exam-view-tabs.tsx` and `course-category-courses.tsx`;
  - with D1a, a category list beside the grid on desktop (the current one marked with a bar, a hover tint, subcategories below their parent);
  - lists reveal as they scroll in.

**U4b: detail pages, dashboard, results and the rest**
- **Detail pages** (`detail-layout`, `exam-page`, `module-page`, `course-page`):
  - the cover in a rounded frame with `shadow-elev-2`;
  - the buy card gets `shadow-elev-2` and an accent top border;
  - included items, teacher cards and reviews get the ListRow and Card effects;
  - the favourite heart pops when toggled.
- **Dashboard** (`home-page.tsx`, `popular-section.tsx`): the welcome and reminder cards get a tinted start edge; the doors lift; the upcoming exam gets a live dot; lower sections reveal as they scroll in.
- **Results:**
  - the results hub rows get status stripes, as in U4a, and the score sits in a round badge;
  - the result summary's score bar fills from 0 on first view (outside the calm wrapper);
  - the leaderboard's top three rows get gold, silver and bronze stripes.
- **Course lesson page** (`learn-page.tsx`, `course-contents.tsx`): lesson rows get ListRow effects, and the current lesson is marked with a bar and a play icon. The video player does not change.
- **Account, notices, announcements, reviews, my-admission and the routine page:**
  - PageHeader `band` on hub pages;
  - cards and rows take the Stage 2 effects.

**U4c: sign-in pages** (`app/(auth)/*`, student host only)
- From 1024 px up, a two-column layout: a navy brand panel (logo, the hero line, three short points, a soft pattern) beside the form card.
- Phones: unchanged apart from the card shadow.
- The admin host's sign-in (`StaffAuthShell`) does not change.

**Done when:** every page in the Stage 0 list (except the paper) has been compared with its "before" screenshot in both themes at 390 and 1366 px; nothing overflows on a 360 px phone; Bangla text does not clip in badges and buttons. Then **Review 2**.

## Stage 5. Admin panel (U5, wave 3)

The same effects, toned down: a 2 px card lift, no lift on rows, shorter durations.
- **Sidebar** (`staff-sidebar.tsx`, `staff-nav.ts`):
  - a hover tint, the icon slides 2 px, and the current-item bar animates in;
  - accordion groups open and close with a `grid-template-rows` 0fr→1fr animation;
  - count badges pop.
- **Header** (`staff-shell.tsx`, `staff-quick-search.tsx`, `staff-profile-menu.tsx`):
  - `shadow-elev-1` once scrolled;
  - quick search: the focus halo, and the menu animation on its results;
  - the profile menu uses `ui/menu.ts`;
  - the phone drawer becomes `Drawer` from the start edge.
- **Dashboards** (`staff/home/*`): stat cards get an icon tile, a 2 px lift and an accent border; shortcut arrows slide; getting-started steps use the Stepper look.
- **Charts** (`finance-chart.tsx`, `accounting/month-chart.tsx`): the hover tooltip fades in. Nothing else changes.
- Everything else in the admin panel takes the Stage 2 effects automatically.

## Stage 6. Sweep (U6a, U6b; wave 4) and checks (orchestrator)

**Hand-styled buttons:** 41 files have raw `<button>`s outside `components/ui/`, not counting the sitting, PDF and video files. The lists are in the U6a and U6b briefs.
- After wave 3, the agents add `fx.ts` effects to raw buttons that act as buttons, and do not move them onto `Button` (that would change markup and tests).
- Never touched: `student/sitting/*`, `pdf/*` and `lms/student/video-player.tsx`.

**Fixed colours:**
- `landing/numbers.tsx` gets theme variables (its layout stays for Stage 7);
- `whatsapp-join-link.tsx` keeps WhatsApp green;
- `pdf-watermark` and the video player are left alone.

**Orchestrator checks:**
1. **Motion:** only `transform`/`translate`/`scale`, `opacity` and `box-shadow` animate; the one exception is the admin accordion's grid rows. Under reduced motion nothing moves and nothing stays hidden.
2. **Size:** the built CSS grows by no more than about 15 KB, compared with the `d519cedf` build.
3. **Browser check:**
   - Chrome and Firefox on desktop; 360 and 390 px phone width;
   - both themes (light, dark, and "system" with the OS set to dark); Bangla and English;
   - a keyboard-only pass through the header, panels, drawer, tabs and dialogs;
   - the paper (sit, preview, result review) checked against its "before" screenshots.
4. **Tests:** only when Shahriar says (memory `no-tests-unless-asked`). 19 test files check CSS classes and may need updating then:
   - `accounting/month-chart`, `finance/finance-page`, `home/popular-half`, `mcq-paper/paper-layer`, `mcq-paper/paper-page`, `my-admission/page`;
   - `pur-fnd/access-badge`, `reviews/review-places`, `rich-text-look/rich-text-layout`, `staff-results/result-upload-dialog`, `student-buy/category-exams`, `student-buy/exam-row`;
   - `ws-p4/compact-wish-list`, `ws-p4/detail-layout`, `ws-p4/detail-pages`, `ws4/pdf-fullscreen`, `ws9/button-skeleton`, `ws9/control-states`.

   The two `mcq-paper` tests must pass without any change.
5. **Review 3**, before any merge.

## Stage 7. Homepage (waits for the client's brief)

When the brief comes, the landing sections are redesigned with the Stage 1–2 foundations. Ideas to show the client with the brief:
- a statistics card overlapping the banner, with numbers that count up;
- larger centred section headings with a subtitle;
- alternating section backgrounds;
- a slideshow in the hero;
- promo cards.

## Release notes (for later)

- Web only. Build with `OFFLINE_ADMISSION=1`, `COURSES=1` and an **empty** API base (memories `release-build-offline-flag` and `web-build-api-base`). Check the built chunks before the swap.
- No migration and no API restart.
- After release, signed-in checks:
  - the student header, panels and drawer;
  - one package, one course and the dashboard;
  - an admin list and a dialog;
  - one sitting, one preview and one result review, to confirm the paper is unchanged.
