# Agent E progress: phone optional (PLAN.md Part 5)

## Step 1: API, exams and the phone at payment (done, compiles)

- `auth/StudentPhoneGuard`: `require` replaced by `phoneForPayment(userId, provided)` (REQUIRES_NEW). Account phone wins; else
  `provided` is required (403 `PHONE_REQUIRED`, "Enter your mobile number to pay."), normalised, refused if taken (409), saved.
- `exams/LiveExamSittingService`: guard removed from `take` and `retake`; field and constructor parameter removed.
- `exams/LiveExamOrderService.initiate`: phone resolved after the gateway check and before any order is written, from body
  `phone`; passed to `checkout` and `redirect` (the open-order path uses the same value); name fallback "Student".
- `lms/money/LmsOrderRequest`: `phone` component added; a 3-argument constructor keeps the existing test call sites compiling
  (their files are not in this brief).
- `lms/money/LmsOrderController.readRequest`: reads optional `phone`.
- `lms/money/LmsOrderService.initiate`: phone resolved before `tx.place`; passed to `checkout`; name fallback "Student".
- `exams/StudentOwnAccessService`: `PHONE_REQUIRED` reason removed; `viewer` checks the student exists by count (no phone read).
- `exams/ExamMailTexts`: "—" for a missing phone in the purchase notice.
- Compile: `dec-mvn.ps1 -Agent E -Goal test-compile`, exit 0.

## Needs orchestrator

- None so far.

## Step 2: API, sign-up, `/me` and the video strip (done, compiles)

- `auth/AuthService.register`: a null or blank phone stores null and skips the duplicate check; a given phone is checked as before.
- `auth/AuthController.RegisterRequest`: `phone` no longer `@NotBlank`.
- `auth/AuthService.MeView`: `boolean hasPhone` added after `phoneRequired`; `phoneRequired` is always false; the one
  constructor call in `me` updated.
- `lms/learn/LearnItemService.watermark`: selects `student_code`; the second part is the phone, or the student code when
  the account has no phone (`watermarkMark`).
- Compile: `dec-mvn.ps1 -Agent E -Goal test-compile`, exit 0.

## Step 3: API tests (written, compiles, not run)

- `auth/GoogleSignInIT`: new Google account expects `phoneRequired` false and `hasPhone` false; the test formerly named
  `phoneIsRequiredBeforePurchaseOrASittingAndCanBeSetOnce` is now `aPhonelessStudentCanSitButMustGiveAPhoneToPay`: take and
  retake answer 404 for an unknown exam (not PHONE_REQUIRED); `/me/phone` still sets the phone once and then `hasPhone` is true.
  The order-without-phone assertion moved to `PhoneOptionalIT`, because an order checks the exam before the phone and a random
  exam id would answer 404 first.
- `exams/PublicAccessIT`: a phoneless student now sees `NONE`, can buy (`true`, no reason) for a priced module and exam; a
  free-price exam still gives `PRICE_REQUIRED`.
- Other tests: no test expects a 400 for a register without a phone; no other test expects `PHONE_REQUIRED`.
- `auth/PhoneOptionalIT` (new): register without phone then sign in by email; exam order without phone is `PHONE_REQUIRED`,
  with a local-form phone it starts, saves `+880...` to the account and the gateway gets it as the checkout phone; a second
  order needs no phone; a phone another account has is `DUPLICATE_PHONE` (409); `12345` is `VALIDATION_FAILED` (400); a course
  order behaves the same (`/api/v1/lms/orders`); the video strip shows the student code for a phoneless student.

## Decision recorded for the orchestrator

- `StudentPhoneGuard.phoneForPayment` is `@Transactional` (joins a caller's transaction), not `REQUIRES_NEW` as the brief said.
  Reason: `LmsOrderIT` is `@Transactional` and its users exist only in that transaction, so a new transaction could not see
  them. No payment caller has a transaction of its own in production, so the phone still commits before the order is written.
- `LmsOrderRequest` keeps its three-argument constructor (a secondary constructor), so `LmsOrderIT` and `LmsOrderCallbackIT`
  are unchanged; those files are not in this brief.

## Step 4: web (type-check and eslint pass; tests not run)

- `lib/api/exam/types.ts`: `Me.hasPhone` added; `phoneRequired` documented as always false.
- `login/google/page.tsx`: no redirect to set-phone after Google sign-in.
- `set-phone/page.tsx`: the guard uses `hasPhone` (not `phoneRequired`); the field is optional; an empty submit goes on; a
  "Skip for now" link goes to `next` or `/`; intro line says the number is optional.
- `register/page.tsx`: phone optional (empty allowed, a filled one must be valid); without a phone the new account signs in
  with its email.
- `home-page.tsx`: the phone nudge shows when `!hasPhone`.
- `exam-page.tsx`, `module-page.tsx`: the Add-phone branch removed; the normal Buy button shows.
- `purchase-sheet.tsx`, `lib/api/exam/purchase.ts`: a mobile number field shown only when the account has none, sent as
  `phone` with the order; PHONE_REQUIRED, DUPLICATE_PHONE and a bad number show under the field; the set-phone link is gone.
  `PurchaseTarget` and `useBundleOrder` accept an optional `phone`.
- `lms/student/checkout-page.tsx`, `lib/api/lms/types.ts`: the same field and errors; `phone` sent with the course order.
- en/bn: `auth.ts` (setPhone intro/skip, optional wording), `home.ts` (nudge), `purchase.ts` (`phone.*`), `courses.ts`
  (checkout `phone*`). No key deleted.
- Not changed (no phone expectation breaks): `tests/pur-stu/access.test.ts` (the PHONE_REQUIRED copy key still exists),
  `tests/student-footer/footer.test.tsx` (`/set-phone` is still a page), `tests/ws3/home-page.test.tsx` (fixture has a phone).
- New `tests/dec-e/phone-optional.test.tsx`: the sheet field shows only without a phone and sends `phone`; empty and invalid
  numbers stop before any request; Google sign-in with no phone goes on, not to set-phone; the set-phone page has Skip.

## Needs orchestrator

- `web/src/components/student/catalog/bundle-selection.tsx` (not in the brief): a bundle order has no phone field, so a
  student with no phone gets PHONE_REQUIRED and a generic error. It needs the same field as the purchase sheet
  (`useBundleOrder` already takes `phone`).
- `web/src/components/student/sitting/sitting-entry.tsx` (not in the brief): still handles `PHONE_REQUIRED` from `take` with
  an "add a phone" message. The API no longer sends it for take, so that branch is dead, not harmful.
- `web/src/i18n/messages/en/purchase.ts` `errors.phoneRequired` (and bn) is no longer used by the sheet; left in place.
