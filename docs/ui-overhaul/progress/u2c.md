# u2c: progress
## Done
- Step 1: Dialog overlay fade in/out and blur; content rise-in on phones, grow-in on desktop, fade-out on close; close button gets fx-transition, fx.tint and fx.pressIcon. ConfirmDialog and Sheet use Dialog unchanged (they draw no overlay or panel of their own). (commit c4d04207)
- Step 2: New Drawer (`drawer.tsx`): side panel on Radix Dialog with the Dialog focus handling, slide in/out by side, title, close IconButton, scrolling body and optional footer. (commit pending)
## Not done / doubts
- Dialog close button: `hover:bg-bg` (existing) and `fx:hover:bg-accent/10` (fx.tint) both set hover background; the one that wins depends on CSS order. To check in the browser.
- Dialog content on phones: `fx:max-sm:animate-rise-in` and `fx:data-[state=closed]:animate-fade-out` both set `animation`; the closed state should win by CSS order. To check in the browser.
- Drawer overlay: uses only the fx classes of Dialog's overlay, not its dead `motion-safe:` classes (new code). Drawer close uses IconButton via `RadixDialog.Close asChild`; IconButton does not forward refs, which is harmless here.
## Needs orchestrator
- (none yet)
## Callers left alone (class clashes)
- (to fill)
