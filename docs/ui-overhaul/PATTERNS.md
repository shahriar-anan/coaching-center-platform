# UI overhaul: code patterns (every agent reads this first)

These rules apply to every agent from U2a on. Stage 1 (U1) creates the variables, the `fx:` variant and `components/ui/fx.ts` described here. If something you need is missing from this file, do not invent your own version. Write it under "Needs orchestrator" in your progress file and carry on.

## 1. The ten rules

1. **Every new effect class uses the `fx:` variant, or a string from `fx.ts`.**
   - Write `fx:hover:-translate-y-1`, never `hover:-translate-y-1`.
   - `fx:` switches the effect off inside the exam paper (any element marked `data-calm`).
   - This applies everywhere, student and admin, even in files that the paper never shows.
2. **Never remove or change a class that is already there.** Add the new classes beside it.
   - The one allowed swap: `transition-colors`, `transition`, `transition-all` or `transition-transform` may be replaced with `fx-transition` (from `fx.transition`).
   - Old durations (`duration-150` and so on) may stay; they do no harm.
3. **Colours come only from theme variables:** `bg-card`, `text-text-accent`, `border-accent`, `bg-accent/10`, `shadow-elev-2` and so on.
   - Never a hex value, `rgb()` or Tailwind palette colours like `bg-blue-500`.
   - **Never `dark:`.** It misses the "system dark" case. If dark mode needs a different value, ask the orchestrator for a theme variable.
4. **Animate only `translate`, `scale`, `rotate`, `opacity`, `box-shadow`, colours, and `background-position`** (the latter for the shimmer only).
   - Never animate `width`, `height`, `margin`, `padding`, `top` or `left`.
   - Only exception: the admin sidebar accordion (U5), which uses `grid-template-rows`.
5. **"Selected" or "current" always has a second cue as well as colour:** a bar, bold text, an underline, or an icon.
6. **Hover is never the only way in.** Anything that opens on hover must also open on click and on the keyboard.
   - Tailwind v4's `hover:` already does nothing on touch screens, so you need no `@media (hover)` of your own.
   - Do not remove `focus-visible` styles.
7. **No layout shift.** A hover effect must not change an element's size or push neighbours.
   - Use `translate`, `scale`, `shadow` and `before:` / `after:` bars.
   - Never add a hover border where none was before: give it `border-transparent` at rest.
8. **No new npm package, no new CSS file.** Only U1 edits `web/src/app/globals.css`.
9. **Never touch these files:**
   - `components/student/sitting/*`;
   - `app/(site)/exam/[examId]/sit/*`;
   - `components/pdf/*`;
   - `lms/student/video-player.tsx`;
   - `components/ui/countdown.tsx`, `components/ui/rich-text-view.tsx`, `components/ui/rich-text-editor.tsx`;
   - `package.json` and `package-lock.json`;
   - any file outside your brief's "Files you own" list.

   If a file you don't own must change, write it under "Needs orchestrator".
10. **Copy the patterns of the file you are in.** Same comment style (a short `/** … */` above each exported function, written as plain sentences), and no reformatting of lines you do not change.

## 2. What U1 provides

### Theme utilities

| Utility | What it is |
|---|---|
| `shadow-elev-0` … `shadow-elev-3` | Shadows, rest → floating. They follow surface and theme automatically. Cards at rest `elev-1`; hovered or floating cards `elev-2`; menus, drawers, dialogs `elev-3`. |
| `shadow-halo` | The soft accent ring for focused text fields. |
| `ease-fx`, `ease-fx-in-out` | Easing curves. `ease-fx` (fast start, soft stop) for almost everything. |
| `fx-transition` | Transitions colour, border, shadow, opacity, translate, scale and rotate, over 150 ms with `ease-fx`. Add `duration-200` or `duration-500` to slow it. |
| `animate-fade-in`, `animate-fade-out` | Opacity in and out (200 ms, 150 ms). |
| `animate-rise-in` | Fades in while rising 12 px (200 ms). |
| `animate-grow-in` | Fades in while scaling up from 0.96 (200 ms). |
| `animate-slide-down` | Menus and panels: fades in while dropping 6 px (150 ms). |
| `animate-slide-in-start` / `animate-slide-in-end` | Drawers coming in from the left or right edge (250 ms). |
| `animate-slide-out-start` / `animate-slide-out-end` | Drawers leaving (200 ms). |
| `animate-shimmer` | Loading sweep; needs the shimmer background in Skeleton (U2c). |
| `animate-pop` | A small bounce for counts, hearts and check marks (300 ms). |
| `data-reveal` attribute | Scroll reveal. Use `<Reveal>` from `ui/reveal.tsx` (U2c), never the attribute by hand. |

Durations: fast 150 ms (`duration-150`), normal 200 ms (`duration-200`), slow 500 ms (`duration-500`, for cover zoom only).

### `components/ui/fx.ts`

Import it as `import { fx } from "@/components/ui/fx";` and combine with `cn(...)`.

| Name | Use it for |
|---|---|
| `fx.transition` | Every element that has any effect below. |
| `fx.press` | Buttons, cards, rows that can be pressed. Scales to 97 %. |
| `fx.pressIcon` | Square icon buttons. Scales to 92 %. |
| `fx.liftButton` | Primary buttons: 1 px up and `elev-2` on hover. |
| `fx.liftCard` | Student-site link cards: 4 px up and `elev-2` on hover. |
| `fx.liftCardStaff` | Admin cards: 2 px up and `elev-2` on hover. |
| `fx.tint` | Hover background tint for rows, menu items, ghost buttons. |
| `fx.borderAccent` | Border turns accent on hover (the element needs a border at rest). |
| `fx.arrowSlide` | Put on an arrow or chevron icon. Its parent needs the class `group`. Slides 4 px on the parent's hover. |
| `fx.iconAccent` | Put on an icon inside a `group` parent. Turns accent on the parent's hover. |
| `fx.rowBar` | A 3 px accent bar that grows on the start edge on hover. |
| `fx.rowBarOn` | The same bar, always shown, for the current or selected row. Use one or the other. |
| `fx.focusHalo` | Text fields: the halo while focused. |
| `fx.zoomFrame` + `fx.zoomImage` | Cover images. `zoomFrame` on the frame (it gets `overflow-hidden` and `group`), `zoomImage` on the `<img>`. Zooms to 105 % on the frame's hover. |

## 3. Worked example (Button, primary)

Before:

```ts
const base = "relative inline-flex items-center justify-center gap-2 rounded-control text-label transition-colors duration-150 …";
primary: "bg-action text-on-action hover:opacity-90 active:opacity-80",
```

After:

```ts
const base = "relative inline-flex items-center justify-center gap-2 rounded-control text-label fx-transition duration-150 …";
primary: cn("bg-action text-on-action hover:opacity-90 active:opacity-80 fx:shadow-elev-1", fx.liftButton, fx.press),
```

- Only `transition-colors` → `fx-transition` was swapped; every old class is still there.
- The new classes come from `fx.ts` or carry `fx:`.
- Under `data-calm`, none of the new classes match, so the button looks exactly as before.

Strings must be whole and written literally in the source, because Tailwind finds classes by reading the files. Never build a class from pieces (`` `fx:${name}` ``, `"translate-y-" + n`).

## 4. Class clashes (no tailwind-merge)

`cn()` is plain `clsx`, so it does not resolve conflicts. If a component adds `fx:shadow-elev-1` and a caller passes `className="shadow-none"`, which one wins depends on CSS order, not on the order in the string.

Before adding a class for a property inside a shared component, search the component's callers for the same property:

```
cd web; git grep -n "<Card[^>]*className=\"[^\"]*shadow-" -- src
```

(Change `Card` and `shadow-` to suit.)
- If callers set that property, put your new class behind a prop instead (for example `elevated`).
- Or leave those callers as they are, and list them in your progress file.

## 5. Text (only if your brief adds text)

- Add each key to both `web/src/i18n/messages/en/<namespace>.ts` and `bn/<namespace>.ts`, only in the namespace your brief names, at the end of the right object. Do not reorder or reformat other keys. The types fail if a key is in one language only.
- **Bangla must be natural Bangla, the way the rest of the file speaks**, never a word-for-word translation. Reuse the terms already in the file, for example:
  - বিস্তারিত দেখুন (details);
  - সব দেখুন (see all);
  - কোর্স (course), পরীক্ষা (exam), প্যাকেজ (package).
- Read the text with `const { t } = useLocale();` from `@/i18n/locale-context`.

## 6. Checks before every commit

From `web\` in your worktree:

```
npx tsc --noEmit -p .
npx eslint <each file you changed>
```

- Both must pass with no new errors.
- **Do not run** `npm run build`, `next build`, `next dev`, `vitest`, `npm test` or any Maven command. The orchestrator builds; tests run only when Shahriar says.
- If `tsc` is slow, wait for it. Do not run two `tsc`s at once.

## 7. Commits

- One commit per numbered step of your brief (or two small steps together).
- Message: one plain sentence saying what changed, in the repo's style, for example "Button: lift, press and glow on hover". End with the attribution line your harness gives you.
- Never push, merge, rebase or amend another commit. Never switch branch.

## 8. Progress file

Keep `docs/ui-overhaul/progress/<your id>.md` in your worktree up to date after each step, and commit it with the step:

```
# <id>: progress
## Done
- Step 1: <what changed> (commit <hash>)
## Not done / doubts
- …
## Needs orchestrator
- <file you could not change, and why>
## Callers left alone (class clashes)
- …
```

## 9. Your final message

List:
- the commits;
- every file you changed;
- each new prop or export, and how to use it;
- anything not done;
- each "Needs orchestrator" item;
- any doubt.

Do not claim that anything looks right or works: you have not seen it in a browser.
