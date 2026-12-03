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

## Step 4: existing tests the age limit could break (read, no change made)
Reasoning from the code and the tests (not run). The limit only bites a PENDING row whose `created_at` is more than 30 minutes before the clock at the moment a scan or delivery runs. Rows queued by the code take the test clock's time (`clock.instant()`). Rows inserted by SQL with `now()` take the database's real time (about 4 Dec 2026), which is later than every test clock (20 Oct, 17 to 28 Nov 2026, 10 Dec 2026, 2027, 2099), so they are never expired.
- `ExamMailIT`: rows inserted by SQL at lines 440 and 462 use `now()`: not expired; no change. The retry test (`aSendFailureLeavesTheSucceededOrderAndRetriesTheSameRow`) scans at the same clock: no change. The hour-before test moves the clock but queues and scans at each step: no change. The rest never move the clock after queueing.
- `InstallmentMailDeliveryIT`: each clock move (17, 21 and 28 Nov) is followed by the job run and a scan at that same time, and the reset sets the clock back; no row waits across a move: no change.
- `InstallmentReminderIT`, `LmsNoticesIT`, `PackageEnrolmentRulesIT`: no assertion on a mail row's status or on sent mail, so nothing a limit could change: no change.
- `OfflineFeeIT`, `BundleOrderIT`, `ExamRevisionIT`, `OfflineAdminIT`: only count rows or read a payload, not status or sent mail: no change.
- `LiveEvaluationIT`: its `scan()` calls are the student reminder job, not the mail scan; no mail assertion: no change.
- No other test inserts into `exam_outbound_mail` or asserts a mail status or a sent message.
Conclusion: no existing test needed a change. If one fails in T1, the likely cause is a test that queues a row by the code, moves the clock more than 30 minutes, and then expects it sent. The worker is asynchronous in the Spring context, so such a row could be handed to it after a clock move.

## Step 5: fire-and-forget mail (report only, no change)
PLAN 2.6 is confirmed from `SmtpEmailSender`: one thread (`newPool`: 1 thread, queue of 50, a full queue rejects and logs via `logFailure`), connect, read and write timeouts of 10 s each (`TIMEOUT_MS`), no retry, nothing stored, so a restart drops the queue. Correction and addition: the queue can delay a mail late in theory. Each queued mail waits for up to 50 earlier sends, and each send can take up to about 30 s when the server stalls, so a verification or reset mail could arrive about 25 minutes late. It is not in `exam_outbound_mail`, so the 30-minute age limit does not cover it. Exam mail does not use this queue: `SmtpExamMailSender` calls `sendPlainNow`/`sendRichNow` synchronously on the exam worker thread, so the age limit and the stop apply there. No change made.
