# U5: admin panel frame and dashboards (wave 3)

The admin panel gets the same effects, toned down: a 2 px lift on cards, no lift on rows, and no scroll reveal. Most admin pages get their effects automatically from the shared components (wave 2). This brief covers the frame, the dashboards and the charts. Follow PATTERNS.md exactly.

## Files you own

- `web/src/components/shell/staff-shell.tsx`, `staff-sidebar.tsx`, `staff-nav.ts`, `staff-profile-menu.tsx`, `staff-quick-search.tsx`
- `web/src/components/staff/home/admin-home.tsx`, `instructor-home.tsx`
- `web/src/components/staff/finance/finance-chart.tsx`
- `web/src/components/staff/accounting/month-chart.tsx`
- `docs/ui-overhaul/progress/u5.md`

`staff-auth-shell.tsx` (the admin sign-in frame) does not change.

## Read first

- `docs/ui-overhaul/PATTERNS.md`
- `web/src/components/ui/fx.ts`, `ui/menu.ts`, `ui/drawer.tsx`
- Each file you own
- These tests, to see which classes they check (do not run or edit them): `web/tests/accounting/month-chart.test.tsx`, `web/tests/finance/finance-page.test.tsx`

## Steps

1. **Sidebar items** (`staff-sidebar.tsx`):
   - items: `group fx-transition`, `fx.tint`;
   - icons: `fx-transition fx:group-hover:translate-x-0.5`;
   - the current item keeps its present marker and adds `fx.rowBarOn`;
   - count badges: `key={count}` and `fx:animate-pop`.
2. **Sidebar accordion** (`staff-sidebar.tsx`). Sub-items open and close with a height animation.
   - Wrap the sub-item list in `<div className={cn("grid fx-transition fx:transition-[grid-template-rows,opacity] duration-200", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")} inert={!open}>`. Inside it goes `<div className="min-h-0 overflow-hidden">…list…</div>`.
   - If the list is rendered only when `open` today, change it to always render with this wrapper. `inert` keeps the closed links out of the tab order and away from screen readers.
   - This is the one place where a layout property (`grid-template-rows`) is animated.
   - The chevron's existing `transition-transform` stays.
3. **Header** (`staff-shell.tsx`).
   - **Shadow once scrolled:** add `fx:shadow-elev-1` to the header when `window.scrollY > 4` (a small hook with a passive scroll listener). If the admin page scrolls inside a container rather than the window, listen to that container instead. Read the layout first.
   - **Phone drawer:** replace the `<Dialog open={drawerOpen} …>` with `<Drawer side="start" open={drawerOpen} onOpenChange={setDrawerOpen} title={t("common.nav.menu")}>`, holding the same contents.
   - **Quick search:** the search `Dialog` stays a `Dialog`.
4. **Profile menu** (`staff-profile-menu.tsx`). It is hand-made, not Radix, so:
   - its trigger button gets `fx-transition`, `fx.press` (keep `transition-colors` → `fx-transition`);
   - its panel gets `shadow-elev-3 fx:animate-slide-down` beside the old classes;
   - its items get `fx.tint`.

   Keep its open and close logic.
5. **Quick search** (`staff-quick-search.tsx`): the field gets the input effects from `controlBase` already, if it uses it. If not, add `fx-transition fx:focus:shadow-halo`. Results: `fx.tint` on each, and `fx:animate-fade-in` on the list.
6. **Dashboards** (`admin-home.tsx`, `instructor-home.tsx`):
   - **Stat cards that are links:** `group fx-transition`, `fx.liftCardStaff`, `fx.borderAccent`, `fx.press`. If a stat card has an icon, put it in a tile: `inline-flex size-10 items-center justify-center rounded-control bg-accent/10 text-text-accent`.
   - **Shortcut links:** an arrow with `fx.arrowSlide` (`group` on the link).
   - **Getting-started steps:** if they are a numbered list, keep it, and give the done steps the `Stepper` component's done look by reusing `Stepper` if it fits. Otherwise leave them and note it.
7. **Charts** (`finance-chart.tsx`, `month-chart.tsx`): the hover tooltip gets `fx:animate-fade-in`. Change nothing else.

## Done when

- Each step passes `npx tsc --noEmit -p .` and eslint on your files.
- Each step is committed, and the progress file is up to date.
