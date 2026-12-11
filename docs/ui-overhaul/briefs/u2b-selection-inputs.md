# U2b: tabs, filters, inputs and tables (wave 2)

Give the shared tabs, segmented filters, switches, inputs, tables and section navigation their hover, focus and selected effects. Follow PATTERNS.md exactly.

## Files you own (all under `web/src/components/ui/`)

`tabs.tsx`, `segmented-control.tsx`, `switch.tsx`, `control.ts`, `field.tsx`, `text-input.tsx`, `search-input.tsx`, `select.tsx`, `textarea.tsx`, `number-input.tsx`, `password-input.tsx`, `date-time-input.tsx`, `file-drop.tsx`, `table.tsx`, `section-nav.tsx`, plus `docs/ui-overhaul/progress/u2b.md`.

## Read first

- `docs/ui-overhaul/PATTERNS.md`
- `web/src/components/ui/fx.ts`
- Each file you own, in full
- These tests, to see which classes they check (do not run or edit them): `web/tests/ws9/control-states.test.tsx` and `web/tests/student-buy/category-exams.test.tsx`

`FileDrop` is also used on the written exam's sitting page. That is fine: `fx:` turns your changes off there. Never edit the sitting files.

## Steps

1. **Tabs** (`tabs.tsx`).
   - **Trigger:** `transition-colors` → `fx-transition`.
   - **Underline style:** a bar that grows from the centre.
     - Add to the underline branch: `relative fx:data-[state=active]:border-transparent fx:after:absolute fx:after:inset-x-3 fx:after:-bottom-0.5 fx:after:h-0.5 fx:after:rounded-full fx:after:bg-action fx:after:scale-x-0 fx:after:transition-[scale] fx:after:duration-200 fx:data-[state=active]:after:scale-x-100 fx:hover:after:scale-x-50 fx:hover:after:bg-border`.
     - Then the selected tab's after-bar must still be `bg-action`: add `fx:data-[state=active]:after:bg-action` (it comes after the hover rule in the list).
     - The old `border-b-2 … data-[state=active]:border-action` stays. Under calm it still draws the line; under `fx` the bar replaces it.
     - Do not make the selected tab bold: bold text is wider and would shift the row. The bar is the non-colour cue.
   - **Pill style:** add `fx:data-[state=active]:shadow-elev-1 fx:data-[state=active]:animate-fade-in`, and `fx.tint` for the not-selected hover.
2. **SegmentedControl.**
   - Give the choice buttons the same pill look: `transition-colors` → `fx-transition`; active adds `fx:shadow-elev-1 fx:animate-fade-in`; inactive adds `fx.tint`; all add `fx.press`.
   - Export two constants, so U4a can move hand-made switches onto the same look:
     - `segmentGroupClasses`: the group `<div>`'s class string;
     - `segmentClasses(active: boolean): string`: one choice's classes.

     Use them inside the component too.
3. **Inputs.**
   - **`control.ts`:** to `controlBase` add `fx-transition` and `fx.focusHalo` by appending the literal strings `fx-transition fx:focus:shadow-halo` (the file has no `cn` import, so write them out). Keep `hover:border-muted` and `focus:border-accent`.
   - **Every input file** (`text-input`, `search-input`, `select`, `textarea`, `number-input`, `password-input`, `date-time-input`): check that it uses `controlBase`. If one builds its own classes instead, add the same two classes there.
   - **The search icon in `search-input`:** add `fx-transition fx:group-focus-within:text-text-accent`, and `group` on its wrapper.
4. **Field label** (`field.tsx`): add `group` to the outer `<div className="grid gap-1.5">`, and to the `<label>` add `fx-transition fx:group-focus-within:text-text-accent`. The error text stays as is.
5. **Switch:** on the knob, `transition-*` → `fx-transition`, plus `ease-fx-in-out duration-200`. On the track, add `fx-transition`. If the knob moves by `translate-x-*` it now animates; if it moves another way, note it in progress and leave it.
6. **FileDrop:** while a file is dragged over (find the state the component already tracks, or `data-` / `aria-` attribute; if there is none, add a `dragging` state set on `dragenter` / `dragover` and cleared on `dragleave` / `drop`), add `fx:border-accent fx:bg-accent/10` and `fx-transition`. The base dashed border stays.
7. **Table** (`table.tsx`).
   - **Desktop clickable rows** (the component's link or `onClick` rows; read how it marks them): add `fx-transition`, `fx.tint`, `fx.rowBar`. Plain rows get nothing.
   - **Phone row cards:** `fx.press`, `fx.borderAccent`.
   - **Header shadow** (optional): if the table has a scroll container with a sticky header, give the header `fx:shadow-elev-1` only while scrolled (a `scrolled` state from the container's `onScroll`, `scrollTop > 0`). If the header is not sticky, skip this and note it.
8. **SectionNav** (`section-nav.tsx`): its items get `fx-transition`, `fx.tint`; the current item gets `fx.rowBarOn` (no bold: it would shift the text). Read how it marks the current item first.

## Done when

- Each step passes `npx tsc --noEmit -p .` and eslint on your files.
- Each step is committed, and the progress file is up to date.
- The final message lists the new exports, `segmentGroupClasses` and `segmentClasses`, with one usage line each.
