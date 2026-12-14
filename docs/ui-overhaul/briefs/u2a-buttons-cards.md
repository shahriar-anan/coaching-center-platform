# U2a: buttons and cards (wave 2)

Give the shared buttons, cards, rows and small display pieces their hover, pressed and selected effects. Follow PATTERNS.md exactly. Every new class uses `fx:` or `fx.ts`, and no old class is removed.

## Files you own (all under `web/src/components/ui/`)

`button.tsx`, `icon-button.tsx`, `card.tsx`, `list-card.tsx`, `section-label.tsx`, `pagination.tsx`, `stepper.tsx`, `stat.tsx`, `summary-strip.tsx`, `badge.tsx`, `pill.tsx`, `stars.tsx`, `copy-field.tsx`, plus `docs/ui-overhaul/progress/u2a.md`.

## Read first

- `docs/ui-overhaul/PATTERNS.md`
- `web/src/components/ui/fx.ts`
- Each file you own, in full
- The test `web/tests/ws9/button-skeleton.test.tsx`, to see which classes it checks. Do not run it and do not edit it; just keep those classes.

## Steps

1. **Button** (`button.tsx`). The worked example in PATTERNS section 3 is this step.
   - `base`: `transition-colors` → `fx-transition`.
   - **primary:** add `fx:shadow-elev-1`, `fx.liftButton`, `fx.press`.
   - **secondary:** add `fx.borderAccent`, `fx.tint`, `fx.press`.
   - **ghost:** add `fx.tint`, `fx.press`.
   - **danger:** add `fx:hover:bg-danger/10`, `fx.press`.
   - **Disabled** (`disabled:` / `aria-disabled:`) must not lift. Add `fx:disabled:translate-y-0 fx:disabled:shadow-none fx:aria-disabled:translate-y-0`.
   - **New optional prop `trailingIcon?: ReactNode`:**
     - render it after `children`, inside the same inner `<span>` in both the link and the button form;
     - wrap it in `<span aria-hidden="true" className={fx.arrowSlide}>`;
     - add `group` to the button's classes **only when `trailingIcon` is given**.

     Document the prop with a one-line comment.
2. **IconButton:** `transition-colors` → `fx-transition` if present; add `fx.tint`, `fx.pressIcon`. The icon is passed in, so do not recolour it here.
3. **Card** (`card.tsx`).
   - **Link form:**
     - `transition-colors` → `fx-transition`; keep `hover:border-accent`;
     - add `group`, `fx.liftCard`, `fx.press`;
     - the chevron: add `fx.arrowSlide`.
   - **New optional prop `interactive?: boolean`** for a non-link card that holds its own link or button. When true, add `fx-transition group`, `fx.liftCard`, `fx.borderAccent`. Do not add `fx.press`: the inner control does that.
   - Do not change the rest shadow (`shadow-[var(--card-shadow)]`).
4. **ListCard and ListRow** (`list-card.tsx`): on the row link, `transition-colors` → `fx-transition`, and add `group`, `fx.rowBar`, `fx.press`. On the chevron, add `fx.arrowSlide`. Keep the existing hover background.
5. **SectionLabel** (`section-label.tsx`).
   - A short accent bar before the title: a `<span aria-hidden="true" className="fx:inline-block fx:h-4 fx:w-1 fx:rounded-full fx:bg-accent fx:me-2 hidden" />`. It is hidden unless `fx:` applies, so add `fx:inline-block` with base `hidden`, written literally as here.
   - If the component has a "see all" link, add `group` to the link, and after its text an `ArrowRight` icon (lucide, `size-4`) with `fx.arrowSlide`.
   - Read the file first. If it has no link, do the bar only.
6. **Pagination and Stepper.**
   - Their buttons get `fx-transition`, `fx.tint`, `fx.press`.
   - **Stepper:** the current step's marker gets `fx:animate-pop`. Give the marker `key={current}` so it replays when the step changes. Only if the marker is a separate element; read the file first.
7. **Stat and SummaryStrip.** Look only, no new props unless one fits:
   - If `Stat` accepts an icon, put the icon in a tile: `inline-flex size-10 items-center justify-center rounded-control bg-accent/10 text-text-accent`. Use that tile only when the icon is given, so other callers are unchanged.
   - Otherwise make no change and note it in progress.
8. **Badge and Pill:** where a component shows a number (a count), give the number's element `key={count}` and `fx:animate-pop`, so it pops when the count changes. Do this only for counts, not text badges.
9. **Stars:** only when the stars are interactive (a rating input). Each star button gets `cn("fx-transition fx:hover:scale-110", fx.pressIcon)`. Display-only stars are unchanged.
10. **CopyField:** the copy button gets `fx.tint`, `fx.pressIcon`; the "copied" check icon gets `fx:animate-pop`.

## Done when

- Each step passes `npx tsc --noEmit -p .` and eslint on your changed files.
- Each step is committed, and the progress file is up to date.
- The final message (PATTERNS section 9) names the new props, `trailingIcon` and `interactive`, with one usage line each.
