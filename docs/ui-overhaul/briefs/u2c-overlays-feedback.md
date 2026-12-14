# U2c: dialogs, drawer, menus, toasts, loading and page headers (wave 2)

Make pop-ups animate in and out, add a side `Drawer` and shared menu classes, and freshen the loading, empty and page-header pieces. Follow PATTERNS.md exactly.

## Files you own (all under `web/src/components/ui/`)

- **Existing:** `dialog.tsx`, `confirm-dialog.tsx`, `sheet.tsx`, `toast.tsx`, `row-menu.tsx`, `shortcuts-popover.tsx`, `skeleton.tsx`, `empty-state.tsx`, `error-state.tsx`, `not-found-state.tsx`, `page-header.tsx`, `breadcrumbs.tsx`, `sticky-action-bar.tsx`, `offline-banner.tsx`
- **New:** `drawer.tsx`, `menu.ts`, `reveal.tsx`
- `docs/ui-overhaul/progress/u2c.md`

## Read first

- `docs/ui-overhaul/PATTERNS.md`, `web/src/components/ui/fx.ts`
- Each file you own, in full
- `web/node_modules/@radix-ui/react-dialog/dist/index.d.mts` (the props); `web/node_modules/@radix-ui/react-dropdown-menu/dist/index.d.mts`
- These tests (do not run or edit them): `web/tests/ws9/button-skeleton.test.tsx`, `web/tests/staff-results/result-upload-dialog.test.tsx`

**How Radix exit animations work:** while closing, Radix sets `data-state="closed"` and keeps the element mounted until a CSS animation on it ends. So an exit needs an `animation`, not a `transition`: `fx:data-[state=closed]:animate-fade-out`.

## Steps

1. **Dialog** (`dialog.tsx`).
   - **Overlay:** keep the old classes and add `fx:animate-fade-in fx:data-[state=closed]:animate-fade-out fx:backdrop-blur-[2px]`.
   - **Content:**
     - keep everything, and add `fx:max-sm:animate-rise-in fx:sm:animate-grow-in fx:data-[state=closed]:animate-fade-out`;
     - change nothing about position or translate: the keyframes use `transform`, which adds to the centring `translate` without replacing it.
   - **Close button:** `fx-transition`, `fx.tint`, `fx.pressIcon`.
   - **Do not remove the dead `motion-safe:animate-in motion-safe:fade-in` classes.** They do nothing, and removing them would only make the diff harder to review.
   - `ConfirmDialog` and `Sheet` use `Dialog`. Read them, and change them only if they draw their own overlay or panel.
2. **Drawer** (new `drawer.tsx`). A full-height side panel on Radix Dialog, with the same focus handling as `Dialog` (copy the `returnFocus` / `onOpenAutoFocus` / `onCloseAutoFocus` pattern from `dialog.tsx`).
   - **Props:** `open`, `onOpenChange`, `title: string`, `side?: "start" | "end"` (default `"end"`), `children`, `footer?: ReactNode`, `className?`.
   - **Overlay:** the same classes as Dialog's overlay.
   - **Panel:** `fixed inset-y-0 z-50 flex w-[min(20rem,85vw)] flex-col bg-card text-text shadow-elev-3`, plus:
     - for the end side: `end-0 fx:animate-slide-in-end fx:data-[state=closed]:animate-slide-out-end`;
     - for the start side: `start-0 fx:animate-slide-in-start fx:data-[state=closed]:animate-slide-out-start`.

     Write both full strings literally and pick one with `side === "start" ? … : …`.
   - **Header row:** the title (`RadixDialog.Title`, `text-section font-semibold`) and a close `IconButton` with the X icon and `t("common.actions.close")`. Check that key exists; Dialog's close button uses one, so copy it.
   - **Body:** `min-h-0 flex-1 overflow-y-auto p-4`. If `footer` is given, it goes in a bottom row with a top border, padded for `env(safe-area-inset-bottom)`.
   - A `/** … */` comment saying what it is for (phone menus).
3. **Menu classes** (new `menu.ts`):

   ```ts
   /** Shared look for drop-down menus and pop-overs (Radix DropdownMenu / Popover content and items). */
   export const menuPanel =
     "z-50 rounded-card border border-border bg-card p-1 text-text shadow-elev-3 fx:data-[state=open]:animate-slide-down fx:data-[state=closed]:animate-fade-out";
   export const menuItem =
     "flex min-h-10 cursor-pointer select-none items-center gap-2 rounded-control px-3 text-label outline-none fx-transition data-[highlighted]:bg-accent/10 data-[disabled]:pointer-events-none data-[disabled]:opacity-50";
   export const menuSeparator = "my-1 h-px bg-border";
   ```

   - In `row-menu.tsx`, add `menuPanel` to the content with `cn(…)`. Keep `min-w-44` and the old classes; `shadow-lg` and `shadow-elev-3` both set the shadow, so the result depends on order. Remove nothing; check the built look in the progress note as "to check".
   - On items, add only `fx.tint` and `fx-transition` beside `itemClass(...)`. Do not replace `itemClass`, because it carries the tone colours.
   - `shortcuts-popover.tsx`: add `fx:data-[state=open]:animate-slide-down fx:data-[state=closed]:animate-fade-out` to the content, and `fx.tint` / `fx.pressIcon` to its trigger button.
4. **Toast** (`toast.tsx`). Keep the old classes, and add `fx:animate-slide-down fx:shadow-elev-3` to the toast card. The close `IconButton` gets its effects from U2a. No exit animation: the toast is removed from state at once, and that stays.
5. **Skeleton.** A shimmer instead of the pulse, only outside calm.
   - Keep `pulse`, and add one more constant: `const shimmer = "fx:animate-shimmer fx:bg-[linear-gradient(90deg,var(--border)_25%,var(--bg)_50%,var(--border)_75%)] fx:bg-[length:200%_100%]";`
   - Use `cn(pulse, shimmer, …)` in the three places.
6. **EmptyState, ErrorState and NotFoundState:** where the icon is drawn, put it in a round tile: `inline-flex size-14 items-center justify-center rounded-full bg-accent/10 text-text-accent`. Only the wrapper changes: keep the icon element, and the text classes stay. If a component draws a solid border, add nothing; the frame stays. Read each file and keep the three alike.
7. **PageHeader** (`page-header.tsx`). A new optional prop `band?: boolean`, default `false`.
   - When `true`, the `<header>` gets `relative isolate -mx-4 mb-5 px-4 pt-5 pb-5 sm:rounded-card fx:bg-[linear-gradient(135deg,color-mix(in_srgb,var(--accent)_12%,var(--card)),var(--card))] border border-border`.
   - The title and breadcrumbs stay as they are. The existing `pb-5` stays: with `band`, write the band classes in a second string joined by `cn` after the existing ones.
   - Add the prop's one-line comment.
8. **Breadcrumbs:** links get `fx-transition fx:hover:text-text-accent fx:hover:underline underline-offset-4`.
9. **StickyActionBar:** add `fx:shadow-elev-3 fx:backdrop-blur fx:bg-card/90`. The old `bg-card` stays.
10. **OfflineBanner:** add `fx:animate-slide-down`.
11. **Reveal** (new `reveal.tsx`, `"use client"`):
    - **`useReveal<T extends HTMLElement>()`** returns a ref callback.
      - On attach, it sets `data-reveal` on the element.
      - If `IntersectionObserver` is missing, or `matchMedia("(prefers-reduced-motion: reduce)").matches`, it adds `is-shown` at once.
      - Otherwise it observes the element with `rootMargin: "0px 0px -10% 0px"`. When the element first intersects, it adds the class `is-shown` and stops observing. It cleans up on detach.
    - **`<Reveal as?="div" index?={0} className? children>`** uses the hook and sets `style={{ "--reveal-delay": \`${Math.min(index, 8) * 60}ms\` } as CSSProperties}` for a stagger, capped at 8 items.
    - A comment saying it is for the student site only. The CSS rules are in `globals.css` (U1).

## Done when

- Each step passes `npx tsc --noEmit -p .` and eslint on your files.
- Each step is committed, and the progress file is up to date.
- The final message gives the full props of `Drawer`, `Reveal` and `PageHeader band`, and the `menu.ts` exports, with one usage example each.
