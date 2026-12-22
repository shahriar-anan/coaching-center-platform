# Brief W1: course web (Publish after save, planned counts, instalments, full-payment discount)

Worktree `F:\cc-wt\cr-w1`, branch `cr/w1-courses`. Wave 2 (A4 is merged). Features: PLAN F1, F2, F3. Contracts: CONTRACTS 3.11, 4, 6.
Owned files: README section 4, row W1.

## Read first

- `web/src/components/lms/staff/course-editor.tsx` (whole), `details-tab.tsx`, `pricing-tab.tsx` (whole), `courses-list-page.tsx` (how a course
  is created)
- `web/src/lib/api/lms/staff.ts` (`useSaveDraft`, `useLmsMutation`, `staffLmsKeys`), `money.ts` (whole), `types.ts`
- `web/src/components/lms/student/course-card.tsx`, `course-page.tsx` (price block and "How to pay"), `checkout-page.tsx`
- `web/src/components/student/catalog/price-view.ts` (read only), `web/src/i18n/messages/{en,bn}/courses.ts`

## Steps (commit after each)

1. **F1 Publish.** In `Workspace.doSave`: `save.mutate(draft, { onSuccess: (saved) => { queryClient.setQueryData(staffLmsKeys.course(course.id), saved);
   setDraft(saved.staged ?? saved.live); toast…; then?.(); } })`. Get `queryClient` with `useQueryClient()`. Leave the `Workspace` key as is.
   Test: render the editor with `mockApi` returning a saved course whose draft differs in shape (e.g. `summaryEn: null` vs `""`), Save,
   expect the Publish button without a refetch.
2. **F2 Planned counts.** Details tab: two required `NumberInput`s "Number of classes" / "Number of exams" (0–999) bound to
   `draft.plannedClasses` / `draft.plannedExams`; show the API field errors under them. Card and course page: show
   `plannedClasses ?? classCount` and `plannedExams ?? examCount` (exams hidden when the shown value is 0). Keep the minutes line as today.
3. **F3a Instalment defaults and checks (pricing tab).**
   - `emptyPart(seq)` → `{ seq, amount: 0, dueDays: 30 * (seq - 1), dueDate: null }`; "Add instalment" uses `emptyPart(parts.length + 1)`;
     removing a part renumbers `seq` (as today) but keeps typed days.
   - Row warnings: a fixed date ≤ today (red: "This date has passed. Its amount will be added to the first payment."); from the 3rd row on,
     a due day not later than the previous row's (red: "This must be later than instalment {n}."). Same rule as A4: rows 2..n compared with
     each other, never with row 1.
   - Under each option: "Instalments total ৳X · Full price ৳Y", plus "৳Z more than paying in full" when X > Y (`text-muted`).
   - `resolveOption(option, null, today)` for the "What the student sees" box (no discount on instalments).
4. **F3b Discount kind.** Replace the single percent field with a `SegmentedControl` "Percent" / "Amount (৳)" and one number field; only
   one of `discountPercent` / `discountAmount` is set, the other null. Ends-at works for both. Show the result: "Full payment: ৳10,000
   (regular ৳12,000)". Add `discounted(amount, percent, fixed)` to `money.ts` if the staff list or the tab needs it.
5. **F3c Student side.** Course page price block and checkout: when the course has instalment options and a discount is on, add
   "if paid in full" after the discounted price; "Or in instalments from ৳X" uses the undiscounted first part (the API now sends it).
   Course card: unchanged except the price label it already shows.
6. **Errors.** Add `partOrder`, `discountBoth`, `discountAmount` to `courses.errors` (en/bn), and labels for the new fields.

## Tests (`web/tests/cr-w1/`, run `npx vitest run tests/cr-w1`)

- Editor: Publish appears right after Save (step 1).
- Details: saving without planned counts shows the API's field errors (mock a 400).
- Pricing: adding parts gives 0/30/60/90 days; a past fixed date shows the warning; an out-of-order row shows the order warning;
  the totals line; switching Percent/Amount clears the other value.
- Card: shows planned numbers when present, uploaded counts when null.
- Course page: "if paid in full" only with options and an active discount.

## Done when

All steps committed; `tsc`, `eslint` on changed files and `vitest run tests/cr-w1` pass; progress file current.

## Pitfalls

- `LmsCourseDraft` types already have the three fields (phase 0); every place that builds a draft object (e.g. a new-course default in
  tests or `courses-list-page.tsx`) must include them as `null`.
- Do not change exam/package price components; only course components.
