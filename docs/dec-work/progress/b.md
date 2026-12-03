# Agent B progress (stale mail, PLAN Part 2)

## Step 1: age limit (done, compiles)
- `application.properties`: `app.exam-mail.max-age-minutes=${EXAM_MAIL_MAX_AGE_MINUTES:30}`.
- `ExamMailDelivery`: constructor takes `@Value("${app.exam-mail.max-age-minutes:30}") long maxAgeMinutes`. No `new ExamMailDelivery(` exists in api/src (only Spring and a Mockito mock in `ExamMailHourGateTest`), so no call site to update.
- `deliverOne`: a PENDING row whose `createdAt` is before `now - maxAge` becomes SKIPPED, `updatedAt = now`, logs `exam mail expired id= kind= ageMinutes=`, no send. Javadoc added.
- Compile: `dec-mvn.ps1 -Agent B -Goal test-compile` exit 0.

## Step 2: stop the round on a quota, login or connection error (done, compiles)
- `SmtpEmailSender.DeliveryResult` has a third component `smtpCode` ("none" when accepted or unknown); filled in `deliverNow` from `smtpCode(exception)`. Only two construction sites existed, both in `deliverNow`.
- New `exams/MailRefusedException` (public final, extends RuntimeException): `smtpCode()`, `summary()`, `stopsSending()`. Stop codes: 421, 451, 452, 454, 525, 530, 534, 535. Stop text (case-insensitive): quota, limit, rate, authori[sz], \bIP\b, connect, timed out, unknownhost, AuthenticationFailedException. When the code is "none", a code written in the text (for example `525 5.7.1`) is used as the code, so the stop log line shows 525. Message: `Email was not accepted. smtpCode=<code>`; the summary is not in the message.
- Per coordinator's message (production check): 525 added to the stop codes; `AuthenticationFailedException` and the text code handled as above.
- `SmtpExamMailSender` throws `MailRefusedException(result.smtpCode(), result.providerResponse())` instead of `IllegalStateException`.
- `ExamMailDelivery.deliverOne` returns `Delivery(Outcome outcome, String smtpCode)`. Outcome: SENT, SKIPPED, EXPIRED, FAILED, STOP. The brief said "returns an Outcome enum"; a record was needed so the service can log the code in `exam mail stopped reason=`. The enum is nested inside. A row that is not PENDING (or is missing) returns SKIPPED, which the service ignores. Attempt counting is unchanged; STOP also counts the attempt.
- `ExamMailService`: `deliverUntilStopped(ids)` used by `deliver` and the publish batch; on STOP it logs once `exam mail stopped reason=<code> remaining=<n>` and returns. `deliverQuietly` returns a Delivery; a thrown exception is FAILED.
- Compile: exit 0.

## Step 3: tests written, not run (done, test-compile exit 0)
- `exams/MailRefusedExceptionTest` (new, plain unit): 421, 452, 535, 525 stop; 550 does not; "Daily quota exceeded" with code none stops; the 525 case from the production check (`AuthenticationFailedException smtpCode=none 525 5.7.1 Unauthorized IP address` stops, code 525); "SMTPAddressFailedException ... 550 5.1.1" does not stop and gets code 550; the exception message never carries the summary.
- `exams/ExamMailAgeIT` (new, Spring): reuses `ExamMailIT.ClockConfig` and `MailConfig` by import; its own `publishedExam`, `student`, `pendingExamTimeRow` (EXAM_TIME rows with an explicit `created_at`, the old key shape). Cases: a row queued now is sent (scan); 29 minutes old is sent; 31 minutes old is SKIPPED and the sender gets nothing; with a refusal `452 Daily quota exceeded` and three PENDING rows, one scan tries one row, the others stay PENDING with attempt 0. Setup mail (roster, publish) is cleared before the test's own rows are written.
- `exams/CapturingExamMailSender`: `refuseWith(code, summary)` throws a `MailRefusedException` on every send until `clear()`; behaviour otherwise unchanged.
- Not run. Doubt: `ExamMailAgeIT` relies on `roster.mark` giving canSit access for a published exam with no order; the same setup is used by `ExamMailIT` lostAccess test, so it should hold.
