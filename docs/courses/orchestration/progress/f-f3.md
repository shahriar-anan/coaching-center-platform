# F3: shared code in com.coachingcenter.api.lms (agent F, 25 Nov 2026)

## Built

- Switch: `LmsSwitch` (`app.courses.enabled`, default off; `application.properties` line `${COURSES_ENABLED:false}`) and
  `LmsSwitchFilter` (404 `RESOURCE_NOT_FOUND` for `/api/v1/lms`, `/api/v1/me/lms`, `/api/v1/staff/lms`, `/api/v1/course-orders`,
  `/api/v1/me/favourites/courses`, before the security chain, as the offline switch does).
- Permissions: `LmsPermissionContributor` and nine constants in `Permissions.java` (`LMS_READ`, `LMS_EDIT`, `LMS_PUBLISH`,
  `LMS_GRANT`, `LMS_PAYMENT_RECORD`, `LMS_PAYMENT_VOID`, `LMS_REFUND`, `LMS_QA_ANSWER`, `LMS_QA_MODERATE`), as contracts section 4.
- Errors: `LmsErrors.refuse(key)` returns the 409 `ApiException` with code `LMS_REFUSED` and message `courses.errors.<key>`; use
  `throw LmsErrors.refuse("...")`. `ErrorCode.LMS_REFUSED` added (one line in `common/error/ErrorCode.java`).
- Drafts: records `LmsCourseDraft`, `LmsSectionDraft`, `LmsItemDraft`, `LmsPaymentOption`, `LmsOptionPart`, `LmsAccessRule`,
  `LmsPdfRef`, `LmsExamRef`, and enums `LmsItemKind`, `LmsAccessKind`, `LmsInstalmentState`, `LmsEnrolmentStatus`, `LmsItemState`.
  Field names as `types.ts`; ids are UUID, days `LocalDate`, instants `Instant`, money `BigDecimal`.
- `LmsDrafts` (JSONB read and write of the live and staged drafts, `liveCourse`, `liveItems`, `findLiveItem`, `writeLive`,
  `writeStaged`, `clearStaged`). It moves documents only; S writes the list columns of `lms_courses`.
- `LmsStanding`: a port of `money.ts` (`dhakaToday(Clock)`, `addDays`, `daysBetween`, `endOfDhakaDay`, `discountActive`,
  `discounted`, `resolveOption`, `accessEndDay`, `optionsPastAccess`, `standing`, `opensPaidItems`). Pure functions.
- `LmsEnrolmentReader`: `liveOf(student, course)`, `byId`, `parts`, `paid` (non-voided payments, refunds taken off), `standingOf`
  (grace days from the course's live draft).
- `LmsAccess`: `itemState` (the rule of the preview store) and `stateFor(course, item, student or null)`.
- Interfaces with do-nothing or logging defaults, for C and M to replace with `@Primary`: `LmsNotices` (`LmsNoticesDefault` logs at
  debug) and `LmsExamGrants` (`LmsExamGrantsDefault` does nothing). Both take ids only.
- `LmsTestData`: JDBC helpers for every agent's tests (user, category, course with a live draft, item index, enrolment with parts,
  payment), in the test sources.

## Tests

Run through `lms-mvn.ps1 -Agent F` (not -Full): 4 classes, 32 tests, all passing.

- `LmsStandingTest` 17 (discount remainder, past fixed dates folded, unoffered options, lock day = due + grace + 1, overdue in
  grace, part paid and overdue, due soon and due today, active, completed, ended, revoked, access end day, options past access,
  Dhaka day, opens paid items).
- `LmsAccessTest` 7 (soon, free open and sign-in, buy, opening states, locked, ended, revoked, due soon still open).
- `LmsSwitchIT` 4 (off by default; every course route 404 with the switch off; other routes unchanged; the flag reads).
- `AuthorizationTest` 4 (touched: `Permissions.java`).

## Decisions and open questions

1. `LmsStanding` uses `BigDecimal` and `LocalDate`. `discounted` rounds to whole taka half up, as `Math.round` does for the
   positive amounts of the TS.
2. `LmsDrafts.findLiveItem` searches the live drafts of non-draft courses for the id (a `LIKE` on the JSONB text first), so it does
   not need the `lms_items` index. Fine for the small course counts of the contract.
3. No JPA entities for the lms tables in F. The shared classes use JDBC. The owning agents add the entities they need.
4. `LmsEnrolmentReader.standingOf` reads the grace days from the live draft, as the TS does (`record.live.graceDays`).
