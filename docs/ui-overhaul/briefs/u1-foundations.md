# U1: foundations (wave 1)

Recommended: the orchestrator does this itself, because every other agent depends on it. **Nothing on screen may change** in this step: it only adds tools that later steps use.

## Files you own

- `web/src/app/globals.css`
- `web/src/components/ui/fx.ts` (new)
- `web/src/components/shell/student-shell.tsx`: only the calm lines in step 4
- `web/src/components/student/catalog/exam-preview.tsx`: only the wrapper in step 5 (D7a)
- `web/src/components/student/result/result-page.tsx`: only the wrapper in step 5 (D7a)
- `docs/ui-overhaul/progress/u1.md`

## Read first

- `web/AGENTS.md`
- `web/src/app/globals.css` (all of it), `web/src/components/ui/cn.ts`
- `web/src/components/shell/student-shell.tsx` lines 50–140 and 380–500
- `web/src/components/student/catalog/exam-preview.tsx`, `web/src/components/student/result/result-page.tsx`
- `web/src/components/student/sitting/paper-layer.tsx`: it looks up `[data-surface="site"]`; do not change that attribute

## Steps

### 1. Variant, theme utilities, animations (`globals.css`)

a. **The variant.** Directly below the existing `@custom-variant dark (…)` line:

```css
/* UI overhaul: effects apply only outside an element marked data-calm (the exam paper). Write every new effect as fx:… */
@custom-variant fx (&:not(:where([data-calm], [data-calm] *)));
```

b. **Shadow utilities.** Inside the existing `@theme inline { … }` block, after `--radius-control`:

```css
  --shadow-elev-0: var(--elev-0);
  --shadow-elev-1: var(--elev-1);
  --shadow-elev-2: var(--elev-2);
  --shadow-elev-3: var(--elev-3);
  --shadow-halo: var(--halo);
```

c. **Easing and animations.** A new `@theme { … }` block directly after the type-scale `@theme` block. Keyframes use `transform`, not `translate`/`scale`: Tailwind's `translate-*` utilities (used to centre dialogs, among other things) set the separate `translate` property, and the two must not fight.

```css
/* UI overhaul: easing and animations. Durations are Tailwind's own (duration-150, -200, -500). */
@theme {
  --ease-fx: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-fx-in-out: cubic-bezier(0.65, 0, 0.35, 1);

  --animate-fade-in: fade-in 200ms cubic-bezier(0.16, 1, 0.3, 1) both;
  --animate-fade-out: fade-out 150ms ease-in both;
  --animate-rise-in: rise-in 200ms cubic-bezier(0.16, 1, 0.3, 1) both;
  --animate-grow-in: grow-in 200ms cubic-bezier(0.16, 1, 0.3, 1) both;
  --animate-slide-down: slide-down 150ms cubic-bezier(0.16, 1, 0.3, 1) both;
  --animate-slide-in-start: slide-in-start 250ms cubic-bezier(0.16, 1, 0.3, 1) both;
  --animate-slide-in-end: slide-in-end 250ms cubic-bezier(0.16, 1, 0.3, 1) both;
  --animate-slide-out-start: slide-out-start 200ms ease-in both;
  --animate-slide-out-end: slide-out-end 200ms ease-in both;
  --animate-shimmer: shimmer 1.4s linear infinite;
  --animate-pop: pop 300ms cubic-bezier(0.16, 1, 0.3, 1) both;

  @keyframes fade-in { from { opacity: 0; } }
  @keyframes fade-out { to { opacity: 0; } }
  @keyframes rise-in { from { opacity: 0; transform: translateY(12px); } }
  @keyframes grow-in { from { opacity: 0; transform: scale(0.96); } }
  @keyframes slide-down { from { opacity: 0; transform: translateY(-6px); } }
  @keyframes slide-in-start { from { transform: translateX(-100%); } }
  @keyframes slide-in-end { from { transform: translateX(100%); } }
  @keyframes slide-out-start { to { transform: translateX(-100%); } }
  @keyframes slide-out-end { to { transform: translateX(100%); } }
  @keyframes shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
  @keyframes pop { 0% { opacity: 0; transform: scale(0.6); } 60% { opacity: 1; transform: scale(1.12); } 100% { transform: scale(1); } }
}
```

d. **The transition utility.** After that block. It reads Tailwind's own `--tw-duration` and `--tw-ease`, so `duration-200` or `ease-fx-in-out` beside it still work whatever the CSS order:

```css
/* Transitions every property the effects change. Pair with duration-* or ease-* to change speed or curve. */
@utility fx-transition {
  transition-property: color, background-color, border-color, outline-color, text-decoration-color, fill, stroke, opacity,
    box-shadow, transform, translate, scale, rotate;
  transition-timing-function: var(--tw-ease, var(--ease-fx));
  transition-duration: var(--tw-duration, 150ms);
}
```

Commit: "UI overhaul foundations: fx variant, shadows, easing and animations".

### 2. Shadow values in all six palette blocks (`globals.css`)

Add these lines at the end of each block. The six blocks start at the lines with `--bg:`:

| Block | Starts with | Surface |
|---|---|---|
| 1 | `[data-surface="site"] {` (light) | site |
| 2 | `[data-surface="staff"] {` (light) | staff |
| 3 | inside `@media (prefers-color-scheme: dark)`: `:root:not([data-theme="light"]), :root:not([data-theme="light"]) [data-surface="site"]` | site, system dark |
| 4 | inside the same media block, the `[data-surface="staff"]` one | staff, system dark |
| 5 | `:root[data-theme="dark"], :root[data-theme="dark"] [data-surface="site"]` | site, dark |
| 6 | `:root[data-theme="dark"] [data-surface="staff"]` | staff, dark |

Block 1 (site, light: soft, tinted navy):

```css
  --elev-0: none;
  --elev-1: 0 1px 2px rgb(20 33 61 / 0.06), 0 2px 8px rgb(20 33 61 / 0.06);
  --elev-2: 0 4px 10px rgb(20 33 61 / 0.08), 0 12px 28px rgb(20 33 61 / 0.12);
  --elev-3: 0 10px 24px rgb(20 33 61 / 0.12), 0 24px 56px rgb(20 33 61 / 0.16);
```

Block 2 (staff, light: flatter):

```css
  --elev-0: none;
  --elev-1: 0 1px 2px rgb(15 23 42 / 0.06), 0 2px 8px rgb(15 23 42 / 0.05);
  --elev-2: 0 2px 6px rgb(15 23 42 / 0.08), 0 8px 20px rgb(15 23 42 / 0.08);
  --elev-3: 0 8px 20px rgb(15 23 42 / 0.12), 0 20px 40px rgb(15 23 42 / 0.12);
```

Blocks 3 to 6 (dark: faint shadows plus a hairline edge):

```css
  --elev-0: none;
  --elev-1: 0 1px 2px rgb(0 0 0 / 0.30);
  --elev-2: 0 4px 12px rgb(0 0 0 / 0.35), 0 0 0 1px rgb(255 255 255 / 0.04);
  --elev-3: 0 12px 32px rgb(0 0 0 / 0.45), 0 0 0 1px rgb(255 255 255 / 0.06);
```

Then one rule after block 6. It is declared on every surface element, so it uses that surface's own accent, light or dark:

```css
/* The focus halo for text fields, from the surface's accent. */
:root,
[data-surface] {
  --halo: 0 0 0 4px color-mix(in srgb, var(--accent) 28%, transparent);
}
```

Commit: "UI overhaul foundations: shadow levels for both surfaces and themes".

### 3. Scroll reveal and reduced motion (`globals.css`)

After the `@media (prefers-reduced-motion: reduce)` block, add:

```css
/* Scroll reveal (ui/reveal.tsx): hidden until the observer marks it shown. Never hidden in the paper or under reduced motion. */
[data-reveal] {
  opacity: 0;
  transform: translateY(12px);
  transition: opacity 500ms var(--ease-fx), transform 500ms var(--ease-fx);
  transition-delay: var(--reveal-delay, 0ms);
}
[data-reveal].is-shown,
[data-calm] [data-reveal],
[data-calm][data-reveal] {
  opacity: 1;
  transform: none;
}
@media (prefers-reduced-motion: reduce) {
  [data-reveal] {
    opacity: 1 !important;
    transform: none !important;
  }
}
```

Do not change the existing reduced-motion block or the `:focus-visible` rule.

Commit: "UI overhaul foundations: scroll reveal rules, never hidden under reduced motion".

### 4. Calm switch on the sitting page (`student-shell.tsx`)

- **The root `<div>`.** In `StudentShell` (the root `<div data-surface="site" …>`), add the attribute `data-calm={SITTING_PATH.test(pathname) ? "" : undefined}`. This puts it in the server HTML, so there is no first-paint flash.
- **`<html>`.** Add this effect, next to the other hooks at the top of `StudentShell` and before any early return. Radix dialogs render outside the shell's `<div>`, so `<html>` must carry the attribute as well.

```ts
  // The exam paper keeps its own look (UI overhaul): fx: effects are off inside data-calm, and dialogs render outside the shell.
  const sitting = SITTING_PATH.test(pathname);
  useEffect(() => {
    const root = document.documentElement;
    if (sitting) {
      root.dataset.calm = "";
    } else {
      delete root.dataset.calm;
    }
    return () => {
      delete root.dataset.calm;
    };
  }, [sitting]);
```

Change nothing else in this file. Commit: "Exam sitting: mark the page calm so the new effects never reach the paper".

### 5. The paper on the preview and result pages (D7a)

- **`exam-preview.tsx`:** wrap the element that renders the inline paper (see the comment "The paper is shown inline", about line 106) in `<div data-calm="" className="contents">…</div>`. `contents` keeps the layout as it is.
- **`result-page.tsx`:** wrap the MCQ answer review (the part that renders `McqQuestion` for each question) the same way. Leave the score summary, the buttons and the leaderboard link outside the wrapper.

Change nothing else in these files. Commit: "Exam preview and result review: keep the paper calm".

If D7 was answered (b), skip this step.

### 6. `components/ui/fx.ts` (new)

Create exactly this:

```ts
/**
 * Shared hover, press and focus effects (UI overhaul, docs/ui-overhaul/PATTERNS.md). Every class is under the fx: variant,
 * so none shows inside an element marked data-calm: the exam paper keeps its look. Join them with cn().
 */
export const fx = {
  /** Animates colour, border, shadow, opacity and movement; put it on every element that uses another effect here. */
  transition: "fx-transition",
  /** Pressed: buttons, cards and rows shrink to 97 %. */
  press: "fx:active:scale-97",
  /** Pressed: square icon buttons shrink to 92 %. */
  pressIcon: "fx:active:scale-92",
  /** Primary buttons: up 1 px with a deeper shadow on hover. */
  liftButton: "fx:hover:-translate-y-px fx:hover:shadow-elev-2",
  /** Student-site link cards: up 4 px with a deeper shadow on hover. */
  liftCard: "fx:hover:-translate-y-1 fx:hover:shadow-elev-2",
  /** Admin cards: up 2 px with a deeper shadow on hover. */
  liftCardStaff: "fx:hover:-translate-y-0.5 fx:hover:shadow-elev-2",
  /** A soft accent tint on hover: rows, menu items, ghost buttons. */
  tint: "fx:hover:bg-accent/10",
  /** The border turns accent on hover; the element needs a border at rest. */
  borderAccent: "fx:hover:border-accent",
  /** On an arrow or chevron inside a `group` parent: slides 4 px towards the end when the parent is hovered. */
  arrowSlide: "fx-transition fx:group-hover:translate-x-1",
  /** On an icon inside a `group` parent: turns accent when the parent is hovered. */
  iconAccent: "fx-transition fx:group-hover:text-text-accent",
  /** A 3 px accent bar that grows on the start edge on hover. */
  rowBar:
    "fx:relative fx:before:absolute fx:before:inset-y-2 fx:before:start-0 fx:before:w-[3px] fx:before:rounded-full fx:before:bg-accent fx:before:scale-y-0 fx:before:transition-[scale] fx:before:duration-200 fx:hover:before:scale-y-100",
  /** The same bar, always shown: the current or selected row. Use instead of rowBar, not with it. */
  rowBarOn:
    "fx:relative fx:before:absolute fx:before:inset-y-2 fx:before:start-0 fx:before:w-[3px] fx:before:rounded-full fx:before:bg-accent",
  /** Text fields: a soft accent ring while focused. */
  focusHalo: "fx:focus:shadow-halo",
  /** The frame of a cover image (also give it `group`, or put it inside one): clips the zoom. */
  zoomFrame: "fx:overflow-hidden",
  /** The cover image: zooms to 105 % when the nearest `group` is hovered. */
  zoomImage: "fx-transition duration-500 fx:group-hover:scale-105",
} as const;
```

Commit: "UI overhaul: shared effect classes".

## Done when

- `npx tsc --noEmit -p .` and `npx eslint` on the changed `.tsx` and `.ts` files pass.
- Orchestrator only, after the merge:
  1. Run `next build` (README section 5).
  2. Confirm `data-calm` is in the built CSS.
  3. Confirm `fx:` rules come **after** the plain utilities: in the built CSS, the first `.fx\:` rule must sit after the `.shadow-\[var\(--card-shadow\)\]` rule. U2a's Card depends on that order. If it is not so, add a note to PATTERNS section 4: "write `fx:` shadows with the `!` suffix (`fx:shadow-elev-2!`)".
  4. Open one site page and one admin page: nothing should look different.
