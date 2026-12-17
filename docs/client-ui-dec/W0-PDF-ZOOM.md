# W0: Full-screen PDF zoom on phones (D-6)

18 Dec 2026. Analysis only, by reading code. No file was changed, no server was started, and the screenshot step (PLAN.md §W0 step 3) was skipped as instructed.

- Worktree: `F:\cc-wt\cui-main`, branch `feat/client-ui-dec`. The viewer file was last changed in `95705ada`.
- Line numbers below refer to `web/src/components/pdf/pdf-viewer-impl.tsx` unless a path is given.

## Summary

The client's report (cannot zoom a PDF in full screen on a phone) comes from two causes that work together, plus one that makes the zoom look broken.

1. **The viewer's scroller tells the browser not to pinch-zoom** (`:398-399`, `touch-pan-x touch-pan-y`). Tailwind compiles this to `touch-action: pan-x pan-y`, with no `pinch-zoom` token.
2. **The app's own pinch handler is cancelled as soon as the browser starts to pan** (`:392-395`, `:650-702`). The browser sends `pointercancel`, the handler drops both pointers, and the zoom is never committed.
3. **Full screen opens at 50%** (`:369-370`, `zoom.ts:1`). On a 390 px phone an A4 page is then about 190 px wide, so the text is unreadable and the client may read this as "cannot zoom". The plan (decision 16) says 80%.

Proposed fix: take the gesture into the app. Set the scroller to `touch-none overscroll-contain`, and rewrite the pointer handler so one finger pans and two fingers pinch about their midpoint with scroll correction. Full screen starts at 0.8. A smaller fallback (let the browser pinch) is described below. Neither is applied.

## Ranked causes

### 1. The scroller forbids pinch-zoom (very likely, Android Chrome and iOS Safari)

- `pdf-viewer-impl.tsx:398` (full screen) and `:399` (inline): `scroll-clean touch-pan-x touch-pan-y overflow-auto ...`.
- Tailwind v4 defines `touch-pan-x` and `touch-pan-y` as `touch-action: var(--tw-pan-x) var(--tw-pan-y) var(--tw-pinch-zoom)`. Only the pan variables are set, so the computed value is `pan-x pan-y`. Checked in `web/node_modules/tailwindcss/dist/lib.js`. The `touch-pinch-zoom` token is what would allow it.
- Effect on Android Chrome: browser pinch-zoom is off for the scroller and everything inside it. A two-finger gesture becomes a pan of the scroller, or nothing.
- Effect on iOS Safari: WebKit's handling of `pan-x pan-y` against a native pinch is not something I could confirm from code (see "Could not determine"). The page-level pinch may still happen, which zooms the visual viewport, not the PDF.
- History (`git blame`): the `touch-pan-x touch-pan-y` classes and the `usePinchZoom` handler (`:650`) were added together in `0ac7fd45` (25 Oct). The two appear never to have been tested together.

### 2. The app's pinch handler is cancelled before it can act (very likely, both phones)

- Wiring: `:392-395` (`onPointerDown`, `onPointerMove`, `onPointerUp={onPointerEnd}`, `onPointerCancel={onPointerEnd}`). Logic: `:664-699` (`usePinchZoom`).
- When the scroller allows pan (cause 1), the browser claims the first finger movement for scrolling and fires `pointercancel` for the touch pointers. This is the normal Pointer Events behaviour when the browser starts a pan. It was not reproduced here.
- `onPointerEnd` (`:686-699`) removes the pointer, resets `startDistance` (`:691`), and commits only if the distance ratio is already more than 5% from 1 (`:695`). The browser's pan threshold is a few pixels, so the ratio is still about 1 and no zoom is committed.
- Net: the JS pinch works only if the fingers move less than the browser's pan threshold before the browser claims them. In practice it never fires.
- Causes 1 and 2 are one failure: the code wants JS pinch, but the CSS hands the gesture to the browser.

### 3. Full screen opens at 50% (likely as a perceived failure)

- `:369-370`: `// Full screen opens at 50% ...` and `if (!full) setZoom(MIN_ZOOM);`. `MIN_ZOOM = 0.5` (`web/src/components/pdf/zoom.ts:1`).
- Scale is fit-to-width times zoom (`:221-222`). Fit-to-width is `(scroller width - 16) / page width`. On a 390 CSS px phone with an A4 page (about 595 pt wide), fit is about 0.63, so at 50% the scale is about 0.31 and the page is about 190 CSS px wide.
- The zoom is kept after leaving full screen (the comment at `:369`), so the inline viewer also starts at 50% afterwards.
- Plan decision 16 says full screen opens at 80%. The code does not do this.

### 4. Full-screen overlay on iOS and scroll chaining (medium, unverified)

- The overlay is `fixed inset-0 z-[60]` (`:312-314`). By itself this is correct.
- The scroller has no `overscroll-contain` (`:398`). The body lock at `:211-212` (`document.body.style.overflow = "hidden"`) is ignored by iOS Safari, so a drag at the scroller edge can scroll the page behind the overlay.
- No `user-scalable=no` is set (`web/src/app/layout.tsx:13-17`), so iOS can pinch the visual viewport. A `position: fixed` element stays laid out to the layout viewport, so after a native pinch the toolbar can leave the screen. The zoom buttons may then be out of view.

### 5. Radix Dialog scroll lock on one-finger drags (medium for scrolling, low for pinch)

- Most viewers sit inside a Dialog: `learn-page.tsx:416-418`, `submitted-page.tsx:67-78`, `written-sitting.tsx:289-298`, `ui/file/pdf-attachment-card.tsx:114-116`, `shop/store/book-gallery.tsx:54-58`. The Dialog content is `overflow-y-auto max-h-[85dvh]` (`web/src/components/ui/dialog.tsx:61`).
- Radix passes `allowPinchZoom: true` (`web/node_modules/@radix-ui/react-dialog/dist/index.mjs:129`). react-remove-scroll returns early for two-finger `touchmove` (`web/node_modules/react-remove-scroll/dist/es2015/SideEffect.js:41-42`). So Radix does not block pinch.
- For one-finger `touchmove`, react-remove-scroll adds a non-passive document listener (`SideEffect.js:140`) and calls `preventDefault` when the touch target cannot scroll in that direction (`SideEffect.js:64`). At the scroller's edge, a drag can be cancelled and the Dialog behind scrolls instead.

### 6. Canvas budget at higher zoom: blank pages (medium-low, device only)

- Touch pixel budget `MAX_PAGE_PIXELS_TOUCH = 4_000_000` (`:66`), used in `pixelRatio` (`:526-531`). The draw window is `rootMargin: "200% 0px"` (`:570`), so about five screens of pages are drawn at once.
- If `getContext("2d")` returns null, the page returns without a message (`:604-607`) and stays blank. A user would read that as "zoom broken" on a memory-limited phone at high zoom.
- Not the cause of the pinch failure. It could be part of "the zoom buttons do not work" at 200% or more.

### 7. Pinch scales around the wrong point (low, shows once pinch works)

- The content wrapper is `origin-top` (`:403`), so the transform origin is the top centre of the widest page, not the fingers' midpoint. The live transform is `scale(ratio)` (`:682`).
- On release the zoom commits (`:696`) but the scroll position is not adjusted, so the view jumps.

## Checked and ruled out

- **Viewport meta.** `layout.tsx:13-17`: `width: "device-width"`, `initialScale: 1`, `viewportFit: "cover"`. No `maximum-scale`, no `user-scalable=no`. Grep of `web/src` and `public` found no other viewport tag. Page-level pinch is allowed. Confirm the served HTML on a device (see checks).
- **Passive listeners.** The viewer calls `preventDefault` only for `contextmenu` (`:317`), never for touch or pointer events. The shells' `scroll` listeners are passive (`student-shell.tsx:103`, `staff-shell.tsx:35`) and irrelevant. React attaches touch listeners as passive at the root, so a `preventDefault` inside a React `onTouchMove` would be ignored. Any fix must use CSS `touch-action` and pointer events.
- **Transform on the Dialog.** `dialog.tsx:63-65` centres with auto margins, not a translate. `globals.css:208` gives `rise-in` the `backwards` fill, and the keyframes are at `:220-221`, so no transform remains after the entrance. The `fixed inset-0` overlay is sized to the viewport. Confirmed.
- **Context menu** (`:317`) and **body overflow lock** (`:211-212`): these affect long-press and background scrolling, not zoom.
- **`scroll-clean`** (`globals.css:600-606`): hides the scrollbar only.
- **z-index.** The overlay (`z-[60]`) sits inside the Dialog's stacking context (`z-50`). The student shell header is `z-20` (`student-shell.tsx:522`) and the toast is `z-50` (`toast.tsx:65`), neither above it.
- **Zoom buttons' code path.** `zoomIn`, `zoomOut` and fit (`:344-362`) call `clampZoom` (`zoom.ts:6-9`). Scale is recomputed (`:222`), and `PdfPage` redraws on a scale change (`:629`). The code looks correct. If they fail on a device, the cause is outside this path (cause 6 or overlay positioning on iOS).

## Proposed fix (not applied)

### Recommended: own the gesture

1. Scroller classes (`:398-399`): replace `touch-pan-x touch-pan-y` with `touch-none overscroll-contain`, in both states.
2. Replace `usePinchZoom` (`:650-702`) with one handler that pans and pinches. Sketch, in words and pseudo-code:

```ts
// One finger: drag scrolls the scroller by hand.
// On pointer down with one touch: remember x, y, scrollLeft, scrollTop.
// On move: scroller.scrollLeft = startLeft - (x - startX); scroller.scrollTop = startTop - (y - startY);

// Two fingers: pinch about the midpoint.
// On the second pointer: startDistance = distance; midpoint in scroller coordinates; ratio = 1.
// On move: ratio = distance / startDistance;
//          content.style.transformOrigin = `${contentX}px ${contentY}px`  // midpoint, in content coordinates
//          content.style.transform = `scale(${ratio})`;
// On release (fewer than two pointers): newZoom = clampZoom(zoom * ratio); setZoom(newZoom);
//          after the commit (useLayoutEffect): scroller.scrollLeft = (scrollLeft + midX) * (newZoom / oldZoom) - midX;
//          the same for scrollTop; clear the transform.
```

The exact arithmetic needs the scroller's bounding rectangle and the content's offset. The implementing agent must work it out and test it on a device.

3. Full-screen start zoom: set to 0.8 (plan decision 16), with a named constant such as `FULL_SCREEN_ZOOM`, in place of `MIN_ZOOM` at `:370`.
4. Add `overscroll-contain` to the inline scroller as well (`:399`).
5. Optional: portal the full-screen layer to `document.body`, as `paper-layer.tsx` does (its comment cites the same reason). This removes the Dialog from the gesture path. Not required once the scroller owns its gestures.

Trade-off: JS scrolling loses native momentum on touch. Add inertia later if needed. The change is confined to one file, about 80 to 120 lines, and needs device testing before release.

### Fallback: let the browser pinch (small, Android first)

- Change `:398-399` to `touch-pan-x touch-pan-y touch-pinch-zoom` (the Tailwind token, present in `tailwindcss/dist/lib.js`).
- Remove the `usePinchZoom` call (`:250`), its wiring (`:392-395`) and the function (`:650-702`). The browser owns pinch now, and `pointercancel` would only fight it.
- This zooms the whole visual viewport, not the PDF's scale. The fixed overlay does not move with the content, so the toolbar can leave the screen when zoomed. Acceptable only as a stopgap.

### Either way

- Full screen starts at 0.8 (above). Leave the button floor at `MIN_ZOOM = 0.5`.
- Add `overscroll-contain` to both scrollers.

## Real-device checks (must confirm before release)

1. Devices: an Android phone on current Chrome, Samsung Internet, an iPhone on iOS 17 or 18 with Safari, and an in-app browser (WhatsApp or Facebook), since the code already notes those.
2. Computed `touch-action` on the scroller (Chrome DevTools remote debugging, or the Safari Web Inspector): before the fix it should read `pan-x pan-y`; after the fix, `none`.
3. Pinch in full screen: does the PDF scale, does the whole page zoom, or nothing happen? Log `pointercancel` and `pointermove` counts to confirm cause 2.
4. Pinch in the inline viewer and in a Dialog viewer (for example the written result's question paper).
5. Zoom buttons: each step changes the pages, the label, and the sharpness. At 300% no page is blank. Test on an older iPhone (memory limit).
6. One-finger drag inside the full screen, including at the top and bottom edges: the page or Dialog behind must not move.
7. iOS: after a pinch, the toolbar and the close button are still reachable. Rotating the phone keeps the zoom and the layout.
8. Full screen opens at a readable size (80%).
9. Leaving full screen keeps the zoom level, and the inline viewer behaves.
10. The served HTML has a viewport tag with no `user-scalable=no` or `maximum-scale` (`view-source` on the device, or `curl` the production page).
11. Confirm the client's build matches this branch. The live build may differ; the report refers to the code at `feat/client-ui-dec`.
12. Desktop regression: mouse wheel and ctrl+wheel still work; Escape closes the full screen.

## Could not determine from code

- Whether Chrome and WebKit fire `pointercancel` exactly as expected when `touch-action` allows a pan. This follows the Pointer Events behaviour, but I did not run it.
- How iOS Safari treats `pan-x pan-y` against a native two-finger pinch, and whether a native pinch still zooms the page while the overlay is open.
- Whether the zoom buttons work on the client's phone. The code path looks correct, but I cannot run it.
- Which page the client was using (Dialog or inline; learn page, written result, submitted paper, attachment, book gallery), and the client's device and browser.
- Canvas memory limits on the client's phone (cause 6).
- No app run, no screenshots, no test runs. All findings come from reading the code and the installed library sources.
