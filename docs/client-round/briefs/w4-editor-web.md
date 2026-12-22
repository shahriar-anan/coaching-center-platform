# Brief W4: book form, number input with Bangla digits, MCQ explanation

Worktree `F:\cc-wt\cr-w4`, branch `cr/w4-editor`. Wave 1. Features: PLAN F12, F13. Contracts: CONTRACTS 3.10 (writer rule), 6.
Owned files: README section 4, row W4.

## Read first

- `web/src/components/shop/admin/catalog/book-editor.tsx` (whole), `book-editor-parts.tsx` (whole), `book-form.ts`, `writers-page.tsx`
- `web/src/components/shop/store/book-page.tsx`, `book-gallery.tsx`, `book-info.tsx`, `book-buy-card.tsx`, `book-tabs.tsx`
- `web/src/lib/api/shop/store.ts` (`useShopInfo`), `admin-catalog.ts` (writer hooks), `types.ts` (`BookDetail`, `BookCard`, `StaffBook`)
- `web/src/components/ui/number-input.tsx`, `text-input.tsx`, `dialog.tsx`
- `web/src/components/student/sitting/mcq-question.tsx` (whole), `web/src/components/student/result/result-page.tsx` (labels block)

## Steps (commit after each)

1. **NumberInput (F13.4).** `type="text"`, `inputMode` = `"decimal"` (keep a passed `inputMode`), `pattern` not used. In `onChange`:
   map `০–৯` to `0–9`, drop every character except digits, one `.` and a leading `-` (only when `min` is below 0 or not given), drop leading
   zeros as today, write the cleaned value back to the input, then call `onChange`. Keep `min`/`max`/`step` attributes (harmless) and the
   existing class names. Add `aria-valuemin`/`aria-valuemax` when given. Test: "২০২৪" → "2024", "১৫০.৫০" → "150.50", "abc" → "", "-5"
   kept only when negatives are allowed. Search the web tests for `spinbutton` (one file) and note it for the orchestrator.
2. **Writer picker (F13.1).** In `book-editor-parts.tsx`:
   - Replace the inner `<form>` with a `<div role="group">`; Save is `type="button"`; Enter in its inputs calls the create function and
     `preventDefault()` (so the book form is not submitted).
   - Fields: "Writer's name" (required) and "Name in the other language" (optional). Send the typed name as `nameBn` when it contains a
     Bangla letter (U+0980–U+09FF), else as `nameEn`; the optional one goes to the other field, or `""` when empty (the API fills a
     blank name from the other one). Do not change the writer hook's types in `admin-catalog.ts` (not your file).
   - The options list shows only when the search has text, or after "Show all writers"; at most 8 rows with "Show more"; a "Hide list"
     button; an empty-search state does not list every writer.
   Same one-name rule on `writers-page.tsx`.
3. **Action bar (F13.2).** New `book-action-bar.tsx`: sticky under the page header (`sticky top-0 z-20 bg-card/95 backdrop-blur`, border,
   `rounded-card`), holds the status pill, Save (`form="book-form"`), Preview, Publish/Hide, Duplicate, Delete with the exact enable rules of
   today's `BookAside`. Remove `BookAside` from the layout; the form takes the full width. Delete the now-unused aside code.
4. **Preview (F13.3).** Split `book-page.tsx`: export `BookPageView({ book, preview })` rendering gallery, info, buy card and tabs from a
   `BookDetail`; `BookPage` keeps the fetching and renders `BookPageView`. New `book-preview-dialog.tsx` builds a `BookDetail` from the form
   and the saved book (cover and pictures from the saved book; writers from the known list; `delivery` from `useShopInfo`; `reviewsEnabled:
   false`; `sets: []`) and shows `<BookPageView preview />` in a wide `Dialog` (max-w 6xl, scrollable). In preview mode the buy card is
   `inert` and there are no shelves, no mobile buy bar, no "recently viewed". A note "Save to see a new cover or pictures" when the form
   has unsaved file changes.
5. **MCQ explanation (F12).** Replace the explanation `<p>` in `mcq-question.tsx` with the panel of PLAN F12. New labels passed through
   the existing `labels` prop (`explanation`, `correctAnswer`, `outcomeCorrect`, `outcomeWrong`, `outcomeSkipped`). `McqQuestion` is
   rendered in only one place, `result-page.tsx` (its `labels` object near line 187); add the new labels there and in `result.ts` (en/bn).
   `sitting.ts` is not needed.

## Tests (`web/tests/cr-w4/`)

- NumberInput conversions (step 1).
- Writer picker: no list before typing; typing filters; Save on a new writer calls the writer API, adds it, and **does not** call the
  book save; one Bangla name goes to `nameBn`.
- Action bar: Publish disabled while dirty; Delete only with the delete permission.
- Preview: opens with the form's title and price; no reviews tab.
- MCQ: panel with correct answer line, outcome pill, line breaks kept (`whitespace-pre-line` class present).

## Done when

All steps committed; `tsc`, `eslint` on changed files and `vitest run tests/cr-w4` pass; progress file current.
