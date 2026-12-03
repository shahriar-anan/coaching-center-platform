# Agent E: phone optional for students (PLAN.md Part 5)

Worktree `F:\cc-wt\dec-e`, branch `dec/e-phone`. API and web. The largest brief: go step by step and commit after each. Read README.md section 3 first, then PLAN.md Part 5.

Decisions (Shahriar, 4 Dec): no phone page after Google sign-in; exams start without a phone; a phone is asked **only when paying** (SSLCommerz needs one) and then saved to the account; the email register form's phone is optional; the course video strip shows name and student code when there is no phone.

## Files you own

API (`api/src/main/java/com/coachingcenter/api/`):
- `auth/StudentPhoneGuard.java`, `auth/AuthService.java` (`register`, `me`/`MeView` only), `auth/AuthController.java` (`RegisterRequest` only)
- `exams/LiveExamSittingService.java` (remove two guard calls only)
- `exams/LiveExamOrderService.java` (`initiate` and the customer name/phone lines in `checkout`)
- `exams/StudentOwnAccessService.java` (the `PHONE_REQUIRED` reason only)
- `lms/money/LmsOrderService.java` (`initiate` and the customer name/phone lines), `lms/money/LmsOrderRequest.java`, `lms/money/LmsOrderController.java` (`readRequest` only)
- `lms/learn/LearnItemService.java` (`watermark` only)
- `exams/ExamMailTexts.java` (the `purchaseNotice` call's phone argument only; agent B does not edit this file)

API tests: `auth/GoogleSignInIT.java`, `exams/PublicAccessIT.java`, any test that expects `PHONE_REQUIRED` or a required register phone, and `auth/PhoneOptionalIT.java` (new).

Web (`web/src/`):
- `app/(auth)/login/google/page.tsx`, `app/(auth)/set-phone/page.tsx`, `app/(auth)/register/page.tsx`
- `components/student/home/home-page.tsx` (nudge text only), `components/student/catalog/exam-page.tsx`, `components/student/catalog/module-page.tsx` (the add-phone buttons only)
- `components/student/purchase/purchase-sheet.tsx`, `lib/api/exam/purchase.ts`
- `components/lms/student/checkout-page.tsx`, `lib/api/lms/types.ts` (`LmsOrderRequest` only)
- `lib/api/exam/types.ts` (`Me` type only), `lib/auth/session-context.tsx` (only if it uses `phoneRequired`)
- en/bn message files: `auth.ts`, `home.ts`, `purchase.ts`, `courses.ts` (`checkout` keys), `catalog.ts` (only if a key is removed from use; do not delete keys)
- Web tests: `tests/pur-stu/access.test.ts`, `tests/student-footer/footer.test.tsx`, `tests/ws3/home-page.test.tsx` (only expectations about the phone), and `tests/dec-e/phone-optional.test.tsx` (new)

`docs/dec-work/progress/e.md`.

## Facts (checked 4 Dec)

- The database allows `users.phone = null` (Google sign-up creates it so). Unique index on phone; several nulls are allowed. Always store null, never `""`.
- `StudentPhoneGuard.require(userId)` throws `ErrorCode.PHONE_REQUIRED` (403). Called in `LiveExamSittingService.take` and `retake`, `LiveExamOrderService.initiate`, `LmsOrderService.initiate`.
- `AuthService.setPhone(userId, phone)` is the rule to copy: `PhoneNumbers.normalize(phone)` (throws a validation error for a bad number), `DUPLICATE_PHONE` (409) when another account has it, catch `DataIntegrityViolationException` as duplicate.
- `AuthService.me` builds `MeView(..., boolean phoneRequired, ...)` with `phoneRequired = phone blank`. Web reads `user.phoneRequired` in `login/google/page.tsx` (redirect to `/set-phone`), `set-phone/page.tsx` (guard), `exam-page.tsx`, `module-page.tsx` (Add-phone button), `home-page.tsx` (nudge, already dismissible).
- `RegisterRequest(@NotBlank String fullName, @NotBlank String phone, @Email @NotBlank String email, ...)`; `AuthService.register` normalises the phone and checks duplicates. Login takes phone or email (`findForLogin`), so an email-only account can sign in.
- Payments: `LiveExamOrderService.initiate(studentId, JsonNode body)` (route `POST /api/v1/live-exam-orders`, body read in the service, e.g. `readReceiptEmail(body)`); `LmsOrderService.initiate(studentId, LmsOrderRequest)` (route `POST /api/v1/lms/orders`, body read by `LmsOrderController.readRequest`). Both send `user.getPhone()` to SSLCommerz as `cus_phone` and use the phone as the name fallback when the profile has no name.
- `StudentOwnAccessService` gives blocked reason `PHONE_REQUIRED` when `!hasPhone`.
- `LearnItemService.watermark(student)` selects `full_name` and `u.phone`; the web strip shows `name · phone`. `student_profiles.student_code` is not null.
- `ExamMailTexts.purchaseNotice` passes `student.getPhone()` to the Master Admin's purchase mail.

## Step 1: API, exams and the phone at payment

1. `StudentPhoneGuard`: replace `require` with `String phoneForPayment(UUID userId, String provided)`: the account's phone if it has one (ignore `provided`); else if `provided` is blank → `PHONE_REQUIRED` 403 with message "Enter your mobile number to pay."; else normalise, refuse a duplicate with `DUPLICATE_PHONE` 409 (as `setPhone`), save it on the user (`saveAndFlush`, catching the integrity error) and return it. Make it `@Transactional(propagation = Propagation.REQUIRES_NEW)` (its own transaction even when a caller has one: the phone stays saved even if the payment then fails; that is intended). Javadoc with the 4 Dec decision.
2. `LiveExamSittingService.take` and `retake`: remove `phones.require(studentId)` and the now unused field and constructor parameter (update every `new LiveExamSittingService(` in main and test code).
3. `LiveExamOrderService.initiate`: read an optional `"phone"` text from the body; `String phone = phones.phoneForPayment(studentId, bodyPhone);` before anything else is written; use that `phone` for `cus_phone`. Name fallback: full name, else `"Student"` (never null).
4. `LmsOrderRequest`: add `String phone` as the last component; `LmsOrderController.readRequest` reads optional `"phone"`; update every `new LmsOrderRequest(` in main and test code (pass `null`). `LmsOrderService.initiate`: as in 3.
5. `StudentOwnAccessService`: drop the `PHONE_REQUIRED` reason (the student can always go to payment; the sheet asks for the phone). Remove `hasPhone` if nothing else uses it.
6. `ExamMailTexts`: pass `phone == null || phone.isBlank() ? "—" : phone` to `purchaseNotice`.

Compile (`dec-mvn.ps1 -Agent E -Goal test-compile`). Commit: "Phone: not needed for exams; asked at payment and saved to the account".

## Step 2: API, sign-up, `/me` and the video strip

1. `MeView`: add `boolean hasPhone` **after** `phoneRequired` (keep `phoneRequired` for older pages, always `false` now). Update the one constructor call.
2. `RegisterRequest.phone`: remove `@NotBlank`. `AuthService.register`: when the phone is null or blank, create the account with `phone = null` and skip the phone checks; otherwise as today.
3. `LearnItemService.watermark`: also select `sp.student_code`; the second part of the watermark is the phone when it is not blank, else the student code. Keep the record's field name (the web shows it as is). One comment line saying why.

Compile. Commit: "Phone optional at sign-up; /me says hasPhone; video strip falls back to the student code".

## Step 3: API tests (written, not run)

1. `GoogleSignInIT`: line ~141 now expects `phoneRequired` false and `hasPhone` false. Rewrite `phoneIsRequiredBeforePurchaseOrASittingAndCanBeSetOnce` (line ~325) as `aPhonelessStudentCanSitButMustGiveAPhoneToPay`: `take`/`retake` no longer answer `PHONE_REQUIRED` (they answer what an unknown exam answers today, 404; assert "not PHONE_REQUIRED" and the status you find in the code); an order without a phone gives `PHONE_REQUIRED`; `POST /api/v1/me/phone` still works once (keep those assertions, with `hasPhone` true afterwards).
2. `PublicAccessIT` lines ~109–110: a phoneless student's access is no longer blocked by `PHONE_REQUIRED` (assert the reason the code now gives, `null` with `canBuy` true where checkout is on; read `assertAccess`).
3. Search all tests for register requests without a phone that expect 400, and for `PHONE_REQUIRED`; update only those expectations.
4. New `PhoneOptionalIT` (copy the setup of `LiveExamPurchaseIT` for orders with a fake gateway, and of the register tests in `AuthLoginIT`/`ActivationIT` for sign-up): register without phone → 201, then login by email works; phoneless order with `"phone"` → the order starts, the account now has the normalised phone, the gateway got it as `cus_phone`; a second order without `"phone"` works; phoneless order with a phone another account has → 409 `DUPLICATE_PHONE`; with a bad phone → 400; a course order (`/api/v1/lms/orders`) behaves the same; the course play grant's watermark is the student code for a phoneless student.

Commit: "Tests: phone optional".

## Step 4: web

1. `Me` type: add `hasPhone?: boolean`. Helper (in the file that already reads the session, or inline): `const hasPhone = user.hasPhone ?? Boolean(user.phone);`.
2. `login/google/page.tsx`: no redirect to `/set-phone`; go to `next` or home as for a student with a phone.
3. `set-phone/page.tsx`: the guard bounces a student who already has a phone (`hasPhone`) to `next` or `/`, not on `phoneRequired`. Add a "Skip" link to `next` or `/`. Title and intro say the number is optional and is asked again only when paying (if not given now).
4. `home-page.tsx`: the phone nudge shows when `!hasPhone`; text says optional (key change in `home.ts`, en and bn).
5. `exam-page.tsx`, `module-page.tsx`: remove the Add-phone branch (`phoneRequired || blockedReason === "PHONE_REQUIRED"`); the normal Buy or Start button shows. Leave the `BlockedReason` type alone.
6. `purchase-sheet.tsx` and `lib/api/exam/purchase.ts`: when `!hasPhone`, a required "Mobile number" field (the repo's `Field`/input components, `inputMode="tel"`, the same phone helpers as `register/page.tsx`: `isPhone`, `normalizePhone`) above the pay button, with the hint "The payment gateway needs a mobile number. It is saved to your account." Send it as `phone` in the order body. Errors: `PHONE_REQUIRED` → field error "Enter your mobile number to pay."; `DUPLICATE_PHONE` → "This number is already used by another account."; validation error on `phone` → "Enter a valid mobile number." Remove the old link to `/set-phone` in the phone problem.
7. `checkout-page.tsx` (courses) and `LmsOrderRequest` (web type): the same field and errors, sent as `phone`.
8. `register/page.tsx`: the phone field is not required; empty is allowed (send no phone); a non-empty phone is still checked with `isPhone`. Hint: "Optional".
9. Texts in en and bn, natural Bangla using the existing words (মোবাইল নম্বর as in the current phone texts; read `auth.ts` and `purchase.ts` first).
10. Web tests: update the phone expectations in `pur-stu/access.test.ts`, `student-footer/footer.test.tsx`, `ws3/home-page.test.tsx`. New `tests/dec-e/phone-optional.test.tsx`: the purchase sheet shows the phone field only without a phone and sends it; the Google page does not go to `/set-phone`; the set-phone page has Skip.

Type-check and lint after each file group. Commit in two or three commits, e.g. "Web: no phone page after Google sign-in; phone optional on sign-up", "Web: ask for the phone on the payment sheets", "Web tests: phone optional".

## Done

Final report per README section 3 rule 13. List every place that still reads `phoneRequired`.
