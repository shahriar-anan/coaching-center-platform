# U3: student header, panels, phone drawer, side menu, tab bar, footer (wave 3)

The student site's frame: everything around the page content. Follow PATTERNS.md exactly. The orchestrator writes the answers to D1, D2, D4 and D5 at the top of your progress file before you start. **Read them first, and build to them.**

## Files you own

- `web/src/components/shell/student-shell.tsx`
- `web/src/components/shell/site-menu.tsx`
- `web/src/components/shell/student-sidebar.tsx`
- `web/src/components/shell/pills.tsx`
- `web/src/components/shell/site-footer.tsx`
- `web/src/components/shell/logo.tsx`
- `web/src/components/shell/social-icons.tsx`
- `web/src/components/shell/nav-panels.tsx` (new)
- `web/src/i18n/messages/en/common.ts` and `bn/common.ts` (new keys only, inside the `nav` object, or a new `navPanels` object at the end)
- `docs/ui-overhaul/progress/u3.md`

## Read first

- `docs/ui-overhaul/PATTERNS.md`, `web/src/components/ui/fx.ts`, `web/src/components/ui/menu.ts`, `web/src/components/ui/drawer.tsx`
- `web/src/components/shell/student-shell.tsx`, all of it. Note `useHeaderHidden` (with `pin`), the path rules (`SITTING_PATH`, `DETAIL_PATH`, `CATEGORY_PATH`, `LEARN_PATH`), `WideNav`, `StudentLinks`, `UserMenu`, `TabBar`, and the `data-calm` lines (from U1: do not touch them)
- `web/src/components/shell/site-menu.tsx`, `student-sidebar.tsx`, `pills.tsx`, `site-footer.tsx`
- `web/src/lib/api/exam/catalog.ts`: `useCategoryTree(examType)` and the tree's types
- `web/src/lib/api/lms/hooks.ts`: `useLmsCategories()`
- `web/src/components/student/landing/steps.tsx`: how the payment logos are drawn as chips
- `docs/exam-site/decisions.md`, the section about the 760 px column (26 Oct)

## Steps

1. **Header bar** (`student-shell.tsx`).
   - **Shadow once scrolled:** add a small hook (or extend `useHeaderHidden`) that returns `scrolled` (`window.scrollY > 4`). Listen to `scroll` with `{ passive: true }`; the hook already listens, so reuse its listener if you can.
   - When scrolled, add `fx:shadow-elev-1` to the `<header>`.
   - The header's `transition-transform` → `fx-transition duration-200`. It must keep the hide-on-scroll slide, so check that `-translate-y-full` still animates: `fx-transition` includes `translate`. Note that under calm, `fx-transition` still applies, because it is a plain utility, not `fx:`.
2. **Current-page underline.**
   - **`StudentLinks` and the links in `WideNav`:**
     - add `relative fx-transition hover:text-text`;
     - add a bar: `fx:after:absolute fx:after:inset-x-0 fx:after:-bottom-1.5 fx:after:h-0.5 fx:after:rounded-full fx:after:bg-accent fx:after:scale-x-0 fx:after:transition-[scale] fx:after:duration-200 fx:hover:after:scale-x-100`;
     - the current page also gets `aria-current="page"` (if it is not already set) and `fx:after:scale-x-100 text-text`.
   - "Current" means `pathname === href` or `pathname.startsWith(href + "/")`, the same as the side menu.
   - Do not make it bold: bold text is wider and shifts the row.
3. **Drop-down panels** (new `nav-panels.tsx`, used by `WideNav`). Follow D5.
   - **`ExamsPanel`.** Replaces `SiteNavDropdown` for the "Exams" item in `WideNav` only. The phone menus keep simple links.
     - A trigger that looks like the other links, with a `ChevronDown` that turns 180° when open (`fx-transition data-[state=open]:rotate-180`).
     - Opens a Radix **Popover** with `className={cn(menuPanel, "w-[min(56rem,calc(100vw-2rem))] p-5")}`, `align="center"`, `sideOffset={12}`.
     - Two columns, "MCQ" and "Written". Each has its top-level categories from `useCategoryTree("MCQ")` and `useCategoryTree("WRITTEN")`: at most 8 per column, each a link to that category's page (copy the href pattern from the category cards in `student/catalog/door-page.tsx` or `exams-door-page.tsx`).
     - Each column ends with a "See all" link to `/mcq` or `/written`, using `group` and `fx.arrowSlide` on an `ArrowRight` icon.
   - **`CoursesPanel`:** the same shape, one or two columns from `useLmsCategories()` (top-level ones only), plus "See all" to `/courses`. Only when `coursesEnabled`.
   - **Panel links:** `menuItem` plus `fx.rowBar`. Loading shows three `Skeleton variant="text"`; an error or an empty list shows just the "See all" link.
   - **Opening:** on click and with Enter or Space (Radix does this); never on hover alone. Escape closes. Call `onOpenChange(open)`, which is `header.pin`, on every open and close.
   - **D5b:** `WideNav` is shown when `pathname === "/"`, **or** to a visitor who is not signed in on any page except the sitting page, from `xl` up.
     - For visitors on other pages, the header uses the same `max-w-7xl` frame as the landing page from `xl` up.
     - Keep `SiteMenu` for visitors below `xl` (step 4 turns it into the drawer).

     With D5a, leave `WideNav`'s placement alone. With D5c, skip this step.
4. **Phone menus become the `Drawer`.**
   - **Signed-in student:** replace the `<Dialog open={drawerOpen} …>` in `StudentShell` with `<Drawer side="start" …>`, holding the same `StudentNavList`. Keep `drawerApplies` and the menu button as they are.
   - **Visitor:** in `site-menu.tsx`, below `xl`, `SiteMenu` opens a `Drawer side="end"` instead of the `DropdownMenu`. Keep the same trigger button. Contents, top to bottom:
     - "Log in" and "Sign up" as full-width `Button`s, copying the hrefs from `UserMenu`'s signed-out branch;
     - the site nav items as links (the "Exams" item as two links, MCQ and Written), each `menuItem` with `fx.rowBar`, the current one with `fx.rowBarOn` and `aria-current`;
     - the language and theme switches at the bottom (in the `footer` prop). Reuse what `pills.tsx` exports; read it first.
   - **D2a:** remove the Publications, Blog, Media and Resources items from `useSiteNav()`. The pages stay; only the menu entries go. **D2b:** keep them, with a small "Soon" pill after each label (new text key).
   - Close the drawer on navigation (each link's `onClick`).
5. **Side menu** (`student-sidebar.tsx`).
   - Items: `fx-transition`, `fx.tint`, `group`; the icon gets `fx-transition fx:group-hover:translate-x-0.5`. The current item: keep its present marker, and add `fx.rowBarOn`.
   - When collapsing, labels fade: give the label `fx-transition` and, when `collapsed`, `opacity-0`, if the label stays mounted. If it unmounts when collapsed, leave it and note it.
   - Unread count: `key={count}` and `fx:animate-pop`.
6. **Tab bar** (`TabBar` in `student-shell.tsx`):
   - the current tab's icon sits in a pill: `rounded-full px-4 py-1 fx:bg-accent/15 fx:animate-grow-in`, on the current tab only;
   - every tab gets `fx.press`;
   - unread count: `key={count}` and `fx:animate-pop`.
7. **Widths** (`student-shell.tsx`, D1).
   - **D1a:** add a path rule, `LIST_PATH = /^\/(packages|courses|mcq|written|exams)\/?$/` and `COURSE_CATEGORY_PATH = /^\/courses\/c\//` for the course category pages. Where the inner column is chosen (the `max-w-3xl` line, about line 492), `LIST_PATH` pages get `lg:max-w-5xl`, as `CATEGORY_PATH` already does.
   - **Sign-in pages:** add `AUTH_PATH = /^\/(login|register|forgot-password|reset-password|activate|code|set-phone)(\/|$)/`, and give those paths `lg:max-w-5xl` the same way. U4c builds a two-column layout that needs it.
   - Write a one-line comment above each new rule, in the style of the others.
8. **Language and theme switches** (`pills.tsx`): their buttons get `fx-transition`, `fx.tint`, `fx.pressIcon`. The theme icon gets `fx-transition fx:rotate-0` and, after a switch, a quick turn: `key={theme}` on the icon with `fx:animate-grow-in`.
9. **Footer** (`site-footer.tsx`, D4a).
   - **Colours.** Remove `OLD_NAVY` and `OLD_NAVY_DARK`, and every `#…` value in the file. Use these instead:
     - **background:** `bg-band`;
     - **text:** `text-on-band`;
     - **muted text:** `text-on-band/70`;
     - **lines:** `border-on-band/15`;
     - **hover colour:** `text-accent`.

     `--band` is the logo navy in light mode and a lighter navy in both dark blocks, so the footer follows the theme by itself.
   - **Same content and links as today**, in the same order. With D2a, drop any footer links to the four coming-soon pages.
   - **Headings:** `text-label font-semibold uppercase` is not allowed for Bangla, so use `text-label font-semibold`.
   - **Links:** `fx-transition fx:hover:text-accent fx:hover:translate-x-0.5`.
   - **Social icons:** each in `inline-flex size-10 items-center justify-center rounded-full bg-on-band/10 fx-transition fx:hover:bg-accent fx:hover:text-on-accent`, with `fx.pressIcon`.
   - **The two app-store buttons:** keep them, with the hover written with theme classes (`hover:bg-on-band hover:text-band`) instead of `#05325B`.
   - **Payment logos:** replace the single `/brand/payment-methods.png` image with the chip list from `landing/steps.tsx`. Copy the `paymentLogos` array (do not import it from the landing file) and draw each on a white chip: `rounded-control bg-white px-2 py-1`. `bg-white` is allowed here, because the logos need a white ground in both themes. Keep the accessible label.
10. **Last pass.** Run through `student-shell.tsx` once more and confirm:
    - nothing was removed from the `data-calm` lines;
    - `SITTING_PATH` pages still get no tab bar, no footer and no side menu;
    - `header.pin` is called by every panel and drawer.

## Text

New keys go only in `common.ts` (en and bn), for example:
- `navPanels.seeAllMcq`, `navPanels.seeAllWritten`, `navPanels.seeAllCourses`;
- `navPanels.mcq`, `navPanels.written`;
- `nav.soon` (D2b only).

Before adding, check that a fitting key does not already exist (`landing.navMcq`, `landing.navWritten`, `courses.nav.menu` and so on); reuse those instead. Bangla must be natural: সব দেখুন, এমসিকিউ পরীক্ষা, লিখিত পরীক্ষা, শিগগিরই আসছে.

## Done when

- Each step passes `npx tsc --noEmit -p .` and eslint on your files.
- Each step is committed, and the progress file is up to date.
- The final message lists:
  - which decision answers you built to;
  - the new path rules;
  - anything left for the orchestrator (label unmounting, and so on).
