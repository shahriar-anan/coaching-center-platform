# u2c: progress
## Done
- Step 1: Dialog overlay fades in and out, with a 2 px blur; content rises in on phones, grows in on desktop, fades out on close; close button gets fx-transition, fx.tint and fx.pressIcon. ConfirmDialog and Sheet draw no overlay or panel of their own, so they are unchanged. (c4d04207)
- Step 2: New `drawer.tsx`: a side panel on Radix Dialog with the Dialog focus handling; slides in and out from the start or end edge; title, close IconButton, scrolling body, optional footer. (22fd063b)
- Step 3: New `menu.ts` (menuPanel, menuItem, menuSeparator). RowMenu: menuPanel on the content (old classes kept, shadow-lg still there); items get fx-transition and fx.tint (tint left off disabled items). ShortcutsPopover: slide down and fade out on the content; fx-transition, fx.tint and fx.pressIcon on the trigger. (a16cfa16)
- Step 4: Toast card: fx:animate-slide-down and fx:shadow-elev-3; no exit animation, as the brief says. (508f08d5)
- Step 5: Skeleton: shimmer constant (fx only) added beside pulse in the three placeholders. (ae2753ba)
- Step 6: EmptyState: the icon sits in a round accent tile, inside the existing text-muted wrapper, so no class is removed. ErrorState and NotFoundState draw no icon, so they are unchanged. (929af072)
- Step 7: PageHeader: optional `band` prop (default false) adds the tinted band classes with cn; title and breadcrumbs unchanged. (857ba89e)
- Step 8: Breadcrumbs: links turn accent with an underline on hover; fx-transition. (63f3cc64)
- Step 9: StickyActionBar: the shadow, blur and translucent card go under `max-md:` (phones only), because on desktop the bar is inline and `md:bg-transparent`. (4a1d1e55)
- Step 10: OfflineBanner: fx:animate-slide-down. (bfc21793)
- Step 11: New `reveal.tsx`: `useReveal()` ref hook and `<Reveal>` for the student site; shown at once without IntersectionObserver or under reduced motion. Not used anywhere yet. (bc3d70a6)
## Not done / doubts
- Dialog close button: `hover:bg-bg` (existing) and `fx:hover:bg-accent/10` (fx.tint) both set the hover background; the one that wins depends on CSS order. To check in the browser.
- Dialog content on phones: `fx:max-sm:animate-rise-in` and `fx:data-[state=closed]:animate-fade-out` both set `animation`; the closed state should win by CSS order. To check in the browser.
- Skeleton: `animate-pulse` (existing) and `fx:animate-shimmer` both set `animation`; the shimmer should win by CSS order. To check in the browser.
- RowMenu content: `shadow-lg` and `shadow-elev-3` both set the shadow; the result depends on CSS order. To check the built look.
- Drawer overlay uses only the fx classes of Dialog's overlay, not its dead `motion-safe:` classes (new code). Drawer close uses IconButton through `RadixDialog.Close asChild`; IconButton does not forward refs, which is harmless here.
- Deviations from the brief: RowMenu tint is off for disabled items; StickyActionBar effects are scoped with `max-md:` (desktop bar is inline); EmptyState tile is an inner span, not a changed wrapper.
- Nothing has been seen in a browser.
## Needs orchestrator
- Reveal (`<Reveal>`) has no caller yet. The student pages (U3/U4) need to adopt it. Its CSS in globals.css is already in place (U1).
## Callers left alone (class clashes)
- RowMenu and ShortcutsPopover take no className prop, so no caller can clash.
- Dialog, Toast, Skeleton, Breadcrumbs, OfflineBanner: no className prop was changed in a way callers could override.
