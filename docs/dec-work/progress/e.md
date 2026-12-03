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
