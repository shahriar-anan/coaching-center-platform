# Agent B progress (stale mail, PLAN Part 2)

## Step 1: age limit (done, compiles)
- `application.properties`: `app.exam-mail.max-age-minutes=${EXAM_MAIL_MAX_AGE_MINUTES:30}`.
- `ExamMailDelivery`: constructor takes `@Value("${app.exam-mail.max-age-minutes:30}") long maxAgeMinutes`. No `new ExamMailDelivery(` exists in api/src (only Spring and a Mockito mock in `ExamMailHourGateTest`), so no call site to update.
- `deliverOne`: a PENDING row whose `createdAt` is before `now - maxAge` becomes SKIPPED, `updatedAt = now`, logs `exam mail expired id= kind= ageMinutes=`, no send. Javadoc added.
- Compile: `dec-mvn.ps1 -Agent B -Goal test-compile` exit 0.
