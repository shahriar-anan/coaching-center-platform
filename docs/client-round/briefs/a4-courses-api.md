# Brief A4: courses API (planned counts, discount for full payment only, discount amount, instalment order)

Worktree `F:\cc-wt\cr-a4`, branch `cr/a4-courses`. Features: PLAN F2, F3 (server). Contracts: CONTRACTS 3.11. Owned files: README
section 4, row A4.

## Read first

- `api/.../lms/LmsCourseDraft.java`, `LmsStanding.java` (whole), `LmsPaymentOption.java`, `LmsOptionPart.java`
- `api/.../lms/staff/LmsDraftChecks.java` (whole), `LmsCourseService.java`, `LmsChangeList.java`
- `api/.../lms/learn/LearnCourseReader.java`, `LearnViews.java`
- `api/.../lms/money/LmsOrderQuote.java` (whole), `LmsOrderTx.java` (read: what it stores from the quote)
- `api/.../lms/LmsErrors.java`
- The 13 test files: `git grep -l "new LmsCourseDraft(" -- api/src/test`

## Steps (commit after each)

1. **Draft fields.** Append `Integer plannedClasses, Integer plannedExams, BigDecimal discountAmount` to `LmsCourseDraft`. Update the two
   main-code constructor calls (`LmsCourseService`, `LmsDraftChecks`) and the 13 test files (add `null, null, null`). Compile with
   test-compile. Old JSON without the fields reads as null (Jackson records); check no code assumes non-null.
2. **Checks.** In `LmsDraftChecks`: planned counts required 0–999 (field errors `plannedClasses`, `plannedExams`); discount percent and
   amount not both (`discountBoth`); amount 1 ≤ x < price, two decimals (`discountAmount`); clear `discountEndsAt` rules apply to both
   kinds as today for the percent. Instalment order (`partOrder`): resolve parts 2..n against today (`dueDate` as is, `dueDays` →
   today + days) and refuse unless strictly increasing from the 2nd part on; never compare with the 1st part. Compile.
3. **Money.** `LmsStanding.discounted(price, percent, amount)`; `discountActive` gains an overload taking the amount (on when percent or
   amount is set and the end date has not passed). Compile.
4. **Full payment only.** `LearnCourseReader.options`: `resolveOption(option, null, today())`. `LearnCourseReader.pricing`: effective =
   `discounted(price, percent, amount)` while active; view percent per CONTRACTS 3.11. `LmsOrderQuote.buyFirst`: FULL uses the new
   `discounted`; instalment path uses `resolveOption(option, null, today)` and passes `null` as the quote's discount percent. Compile.
5. **Card and change list.** Append `plannedClasses`, `plannedExams` to `LearnViews.Card` (from the live draft) and fix its constructor calls;
   `LmsChangeList` reports changes of the three new fields with the labels the other fields use. Compile.

## Tests to write (compile only)

`api/src/test/java/com/coachingcenter/api/lms/LmsClientRoundIT.java` (copy the setup of the nearest course pricing/checkout IT):
- Save without planned counts → field error; with them → saved and on the public card.
- Percent and amount together → `discountBoth`; amount ≥ price → `discountAmount`.
- Parts (today), 30, 30 days → `partOrder`; (today), 30, 60 → saved; (today), fixed date last week, fixed date next week → saved
  (past dates are only warned about on the web).
- Course 12,000, amount 2,000, option 3 × 4,000: public price effective 10,000 (view percent 17); options show 4,000 each; FULL quote 10,000;
  INSTALMENT quote 4,000 with null discount percent.
- A course with a 10% discount: options are no longer discounted.
- Unit test for `LmsStanding.discounted(price, percent, amount)` and the order check (plain JUnit, no Spring).

## Done when

All steps committed; `cr-mvn.ps1 -Agent A4 -Goal test-compile` passes; progress file current.

## Pitfalls

- Course packages (`LmsPackageOrderTx`, `LearnPackageService`) keep the old two-argument `discounted`; do not change packages.
- Existing enrolments keep their stored parts: never recompute stored enrolments.
- `LmsChangeList` may compare drafts field by field; a missing case means the Changes tab silently omits the field.
