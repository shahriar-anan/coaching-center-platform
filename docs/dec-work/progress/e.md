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
