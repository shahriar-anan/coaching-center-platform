# u2c: progress
## Done
- Step 1: Dialog overlay fade in/out and blur; content rise-in on phones, grow-in on desktop, fade-out on close; close button gets fx-transition, fx.tint and fx.pressIcon. ConfirmDialog and Sheet use Dialog unchanged (they draw no overlay or panel of their own). (commit c4d04207)
- Step 2: New Drawer (`drawer.tsx`): side panel on Radix Dialog with the Dialog focus handling, slide in/out by side, title, close IconButton, scrolling body and optional footer. (commit 22fd063b)
- Step 3: New `menu.ts` (menuPanel, menuItem, menuSeparator). RowMenu: menuPanel on the content (old classes kept, `shadow-lg` still there); items get fx-transition and fx.tint (tint not on disabled items). ShortcutsPopover: slide-down / fade-out on the content, fx-transition, fx.tint and fx.pressIcon on the trigger. (commit a16cfa16)
- Step 4: Toast card: fx:animate-slide-down and fx:shadow-elev-3 added; no exit animation (as the brief says). (commit 508f08d5)
- Step 5: Skeleton: shimmer constant (fx only) added to the three placeholders beside pulse. (commit ae2753ba)
- Step 6: EmptyState: the icon sits in a round accent tile (inside the existing text-muted wrapper, so no class is removed). ErrorState and NotFoundState draw no icon, so they are unchanged. No caller passes `icon` to EmptyState yet. (commit pending)
- Step 7: PageHeader: optional `band` prop (default false) that adds the tinted band classes with cn; title and breadcrumbs unchanged. (commit 857ba89e)
- Step 8: Breadcrumbs: link hover to accent with underline, fx-transition. (commit see git log)
- Step 9: StickyActionBar: the shadow, blur and translucent card go under `max-md:` (phones only), because on desktop the bar is inline and `md:bg-transparent`. (commit pending)
- Step 10: OfflineBanner: fx:animate-slide-down. (commit pending)
- Step 11: New `reveal.tsx`: `useReveal()` ref hook and `<Reveal as index className>` for the student site; shown at once without IntersectionObserver or under reduced motion. Not used anywhere yet. (commit pending)
## Not done / doubts
- Dialog close button: `hover:bg-bg` (existing) and `fx:hover:bg-accent/10` (fx.tint) both set hover background; the one that wins depends on CSS order. To check in the browser.
- Dialog content on phones: `fx:max-sm:animate-rise-in` and `fx:data-[state=closed]:animate-fade-out` both set `animation`; the closed state should win by CSS order. To check in the browser.
- Drawer overlay: uses only the fx classes of Dialog's overlay, not its dead `motion-safe:` classes (new code). Drawer close uses IconButton via `RadixDialog.Close asChild`; IconButton does not forward refs, which is harmless here.
- RowMenu content: `shadow-lg` and `shadow-elev-3` both set the shadow; the result depends on CSS order. To check the built look (to check).
- Skeleton: `animate-pulse` (existing) and `fx:animate-shimmer` both set `animation`; the shimmer should win by CSS order, to check in the browser.
- RowMenu items: tint is left off disabled items so they do not look clickable on hover (a small deviation from the brief).
## Needs orchestrator
- Reveal's CSS (globals.css, U1) is in place; no caller uses <Reveal> yet, so it needs the student pages (U3/U4) to adopt it.
- The brief's steps 6 and 8-10 list changes already covered by PATTERNS; no file outside my list was touched.
## Callers left alone (class clashes)
- RowMenu and ShortcutsPopover take no className prop, so no caller can clash.
