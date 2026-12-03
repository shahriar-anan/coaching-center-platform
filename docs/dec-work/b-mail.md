# Agent B: stale mail is dropped, not sent late (PLAN.md Part 2)

Worktree `F:\cc-wt\dec-b`, branch `dec/b-mail`. API only. Read README.md section 3 first, then PLAN.md Part 2. Do **not** contact production, Brevo or SMTP; the diagnosis (PLAN 2.2) is the orchestrator's job.

## Files you own

Main code (`api/src/main/java/com/coachingcenter/api/`):
- `exams/ExamMailDelivery.java`
- `exams/ExamMailService.java`
- `exams/SmtpExamMailSender.java`
- `exams/MailRefusedException.java` (new)
- `auth/SmtpEmailSender.java` (only the `DeliveryResult` record and the two `send...Now` methods that build it)
- `api/src/main/resources/application.properties` (one new line)

Tests (`api/src/test/java/com/coachingcenter/api/`):
- `exams/ExamMailIT.java`, `exams/InstallmentMailDeliveryIT.java`, `exams/CapturingExamMailSender.java`
- `exams/ExamMailAgeIT.java` (new) and `exams/MailRefusedExceptionTest.java` (new)
- any other test that breaks because of the age limit (see step 4), but only the lines that queue or send mail
- `docs/dec-work/progress/b.md`

Do not edit `ExamMailQueue`, `ExamMailTexts`, `ExamMailWorker`, any migration or any reminder job.

## Facts (checked 4 Dec)

- `exam_outbound_mail`: status check allows `PENDING, SENT, SKIPPED, FAILED`; unique `(kind, message_key)`; rows are inserted with `created_at = clock.instant()` by `ExamMailQueue.insert` (`on conflict do nothing`).
- `ExamMailDelivery.deliverOne(UUID)` is `@Transactional`; locks the row; returns if not PENDING; `texts.prepare` → null means SKIPPED; sends; on `RuntimeException` counts the attempt and sets FAILED at `MAX_ATTEMPTS = 3`. It uses an injected `Clock`.
- `ExamMailService.scan()` (every 5 min) sends `queue.pendingIds()`; `submitBatch` sends a publish batch on the worker thread; `deliver(ids)` is used inline. Both loop over ids calling `deliverQuietly`.
- `SmtpExamMailSender` (profiles staging, prod) calls `smtp.sendPlainNow` / `smtp.sendRichNow` and throws `IllegalStateException("Email was not accepted.")` when `!result.accepted()`.
- `SmtpEmailSender.DeliveryResult(boolean accepted, String providerResponse)`; on failure `providerResponse` is `failureSummary(...)`, which already masks addresses and secrets. `SmtpEmailSender.smtpCode(Throwable)` returns the SMTP code as text or `"none"`.

## Step 1: age limit

1. `application.properties`, next to `app.exam-mail.hour-before.enabled`: `app.exam-mail.max-age-minutes=${EXAM_MAIL_MAX_AGE_MINUTES:30}`
2. `ExamMailDelivery`: inject `@Value("${app.exam-mail.max-age-minutes:30}") long maxAgeMinutes` through the constructor (keep the existing parameters; check every `new ExamMailDelivery(` in main and test code and update them, passing 30).
3. In `deliverOne`, right after the PENDING check and `Instant now = clock.instant();`: if `row.getCreatedAt().isBefore(now.minus(Duration.ofMinutes(maxAgeMinutes)))`, set status SKIPPED, `updatedAt = now`, log `log.info("exam mail expired id={} kind={} ageMinutes={}", row.getId(), row.getKind(), minutes)` and return without sending. (Check the getter name for `created_at` in `ExamOutboundMail`.)
4. Javadoc on `deliverOne`: one or two lines saying a mail older than the limit is dropped and never sent (owner's rule, 3 Dec 2026), and that its key stays used, so the same mail is never queued again.

Compile (`dec-mvn.ps1 -Agent B -Goal test-compile`). Commit: "Exam mail: drop a mail still unsent after 30 minutes instead of sending it late".

## Step 2: stop the round on a quota, login or connection error

1. `SmtpEmailSender.DeliveryResult`: add a third component `String smtpCode` (`"none"` when accepted or unknown). Fill it in `deliverNow` from `smtpCode(exception)`. Update every place that builds a `DeliveryResult` (search main and test code).
2. New `exams/MailRefusedException extends RuntimeException` with `smtpCode`, a `summary`, and `boolean stopsSending()`: true when the code is one of `421, 451, 452, 454, 530, 534, 535`, or when the summary matches (case-insensitive) `quota|limit|rate|authori[sz]|\bIP\b|connect|timed out|unknownhost`. Its message is `"Email was not accepted. smtpCode=" + code` (no address; the summary is kept in a field, not in the message).
3. `SmtpExamMailSender`: throw `new MailRefusedException(result.smtpCode(), result.providerResponse())` instead of the `IllegalStateException`.
4. `ExamMailDelivery.deliverOne` returns an `Outcome` enum: `SENT, SKIPPED, EXPIRED, FAILED, STOP` (`STOP` = the send failed with a `MailRefusedException` whose `stopsSending()` is true; the row's attempt is still counted exactly as today). Callers that ignore the result still compile.
5. `ExamMailService`: `deliver(ids)` and the loop in `submitBatch` stop at the first `STOP`, and log once: `log.warn("exam mail stopped reason={} remaining={}", code, remaining)` (code only; never the summary). Rows not reached stay PENDING untouched; the age limit decides them on later scans. `deliverQuietly` returns the outcome (a thrown exception counts as `FAILED`, as today).

Compile. Commit: "Exam mail: stop the round at a quota, login or connection refusal".

## Step 3: tests (written, not run)

- `MailRefusedExceptionTest` (plain unit test): 421, 452 and 535 stop; 550 does not; "Daily quota exceeded" with code none stops; "Recipient address rejected" with 550 does not.
- `ExamMailAgeIT` (copy the setup of `ExamMailIT`: its `ClockConfig`, `MailConfig`, `MutableClock`, `CapturingExamMailSender`): a row created now is sent; a row created 31 minutes before the clock is SKIPPED and the sender got nothing; a row created 29 minutes before is sent. A `failTimes`-style option in `CapturingExamMailSender` that throws `MailRefusedException("452", "quota")`: with three PENDING rows, one scan tries one row, the other two stay PENDING with attempt count 0.
- `CapturingExamMailSender`: add `refuseWith(String code, String summary)` for the test above; keep its current behaviour otherwise.

Commit: "Tests: mail age limit and stop on refusal".

## Step 4: existing tests that the age limit breaks

The limit uses `created_at` against the test's `MutableClock`. A test breaks if it queues or inserts a row and then moves the clock more than 30 minutes forward before the row is sent, or inserts a row by SQL with an old `created_at`. Read and fix (set the row's `created_at` near the clock, or send before moving the clock; never weaken an assertion about what is sent):
- `ExamMailIT` (rows inserted by SQL around lines 440 and 462; the retry test around line 418; the hour-before tests that move the clock)
- `InstallmentMailDeliveryIT` (clock moves by days)
- Also look at: `InstallmentReminderIT`, `OfflineFeeIT`, `LmsNoticesIT`, `BundleOrderIT`, `PackageEnrolmentRulesIT`, `ExamRevisionIT`, `LiveEvaluationIT`. Change only what the age limit breaks; list every change in your progress file.

Commit: "Tests: queue mail at the clock's time where the 30-minute limit applies".

## Step 5: report on the fire-and-forget mail (no code)

In `progress/b.md`, confirm or correct PLAN 2.6 from reading `SmtpEmailSender` (one thread, queue of 50, 10 s timeouts, nothing stored, no retry): can it send a mail late? Do not change it.

## Done

Final report per README section 3 rule 13.
