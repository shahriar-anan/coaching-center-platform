# Online courses: build orchestration

How stages 0 to 8 of [course-feature-plan.md](../course-feature-plan.md) are built by several agents at once. Written 25 Nov 2026 for
the orchestrator session and every agent. Read with [contracts.md](contracts.md) (the shared API contract) and your own workstream
file. Status and resume steps: [ORCHESTRATOR-STATUS.md](ORCHESTRATOR-STATUS.md).

## 1. Shape of the work

| Phase | What | Who | Gate |
|---|---|---|---|
| **1** | Stage 0 clean-up (old course code out) and the foundation everyone builds on: schema V108, entities, shared rules, switch, permissions, error helper, notice facade. | Agent **F** alone. | Gate 1 |
| **2** | Four API workstreams and one web workstream, in parallel. | Agents **S**, **P**, **M**, **C**, **W**. | Gate 2 |
| **3** | Integration (revised 29 Nov, [phase3.md](phase3.md)): catch up with live, fix gate 2, gap slices, preview store removed, the web on the real API, browser check, docs. | Orchestrator (**INT**) with agents **S4**, **M4**, **C4**, **W4** in parallel, then **W5**. | Gate 3 |
| 4 | Release (plan section 16). | Shahriar's go only. | Live checks |

Stage numbers of the plan map onto these: plan stage 0 and the schema part of stage 1 are F; plan stages 1 to 6 are split across S, P,
M and C by area, not by stage; plan stage 7 (preview removal) and 8 (tests) end in phase 3.

## 2. Workstreams and ownership

An agent edits only the files it owns. Anything else is a question to the orchestrator, sent in the agent's report.

| Agent | Spec | Owns (create or change) | Branch / worktree | Reserved migration |
|---|---|---|---|---|
| **F** foundation | [f-foundation.md](f-foundation.md) | Old course code removal (`courses/`, the course parts of `catalog/`, `purchases/CourseRosterService`, `files/`, `exams/ExamAccessService`, `exams/ExamModuleService`, their tests); `lms/` root package; `Permissions.java`; `V108__lms_foundation.sql`; `application*.properties` switch lines. | `lms/f-foundation` in `F:\cc-wt\lms-f` | V108 |
| **S** staff authoring | [s-staff.md](s-staff.md) | `lms/staff/**`, its tests `lms/staff/**IT`. | `lms/s-staff` in `F:\cc-wt\lms-s` | V109 |
| **P** public and learning | [p-learning.md](p-learning.md) | `lms/learn/**`, its tests. | `lms/p-learning` in `F:\cc-wt\lms-p` | V110 |
| **M** money and access | [m-money.md](m-money.md) | `lms/money/**`; `exams/SslCommerzGateway.java` (callback path only); exam grant code for the `COURSE` source (`exams/LiveExamAccess*`, grant entity); `finance/**` and `offline/PaymentRecord*` for course rows; its tests. | `lms/m-money` in `F:\cc-wt\lms-m` | V111 |
| **C** community and notices | [c-community.md](c-community.md) | `lms/community/**`; the `LmsNotices` implementation; course kinds in `StudentNoticeWriter`, `ExamMailTexts`/`EmailTemplates`, staff notification kinds; its tests. | `lms/c-community` in `F:\cc-wt\lms-c` | V112 |
| **W** web | [w-web.md](w-web.md) | `web/**` (not `web/src/lib/api/lms/preview/**` until phase 3). | `lms/w-web` in `F:\cc-wt\lms-w` | none |

Shared file rule: `common/audit/AuditLogIT.java` route list. Each API agent adds its own routes in one block marked
`// LMS-<agent>`; the orchestrator keeps every block when merging.

## 3. Order and dependencies

- F starts alone. S, P, M, C and W start only after **gate 1** passes and F is merged into the integration branch.
- S, P, M and C do not call each other's classes. They share data through the F tables and the F services (`LmsDrafts`, `LmsStanding`,
  `LmsAccess`, `LmsNotices`, `LmsExamGrants`, `LmsErrors`). The two interfaces `LmsNotices` (C implements) and `LmsExamGrants` (M implements) are the only way one area triggers another. A test that needs another area's data inserts rows directly (JDBC helpers in
  `lms/LmsTestData.java`, which F writes and every agent may extend only by adding methods at the end).
- W works against the contract, with the preview store still on; it wires each area to the real API in phase 3.
- Merge order after phase 2: **S, P, C, M, W**. Each merge is followed by the API full suite (section 5).

## 4. Branches and worktrees

- Integration branch: `lms/integration`, made from the commit that holds stage U. Agents branch from it.
- Worktrees: `git worktree add F:\cc-wt\lms-<x> -b lms/<branch> lms/integration`. Copy `F:\coaching-center-platform\api\.env` into the
  worktree's `api\` (it is git-ignored). Web worktree: junction `web\node_modules` to the main checkout's
  (`cmd /c mklink /J F:\cc-wt\lms-w\web\node_modules F:\coaching-center-platform\web\node_modules`).
- Agents commit each finished slice on their branch (`Co-Authored-By` line from their prompt) and write a progress note
  `progress/<x>-<slice>.md` (what was built, tests run and their result, open questions). A slice counts as done only with both.
- Nothing is pushed. Nothing is merged into `demo/client-review` without Shahriar's go.

## 5. Tests and gates (Shahriar, 25 Nov: run the API and web suites after each major stage)

API, always through the runner (own database per agent, limited parallel runs, full runs exclusive):

```
powershell -NoProfile -File docs\courses\orchestration\tools\lms-mvn.ps1 -Agent <X> -Tests "ClassA,ClassB"
powershell -NoProfile -File docs\courses\orchestration\tools\lms-mvn.ps1 -Agent INT -Full
```

- Agents run their own new and touched test classes once per slice, in one call, and rerun only the failing ones. Agents do **not**
  run `-Full` (except F, once, at the end of phase 1). Use a 600000 ms timeout or run in the background.
- Web (W only, in its worktree): `npx tsc --noEmit -p .`, `npx vitest run tests/lms` per slice; `npm run lint` and the full
  `npx vitest run` at the end.

| Gate | Run by | Must pass |
|---|---|---|
| **Gate 1** (after F) | Orchestrator on `lms/integration` | API full suite; web full suite, lint, typecheck (the web is untouched by F, so this is the baseline). |
| **Gate 2** (after S, P, C, M, W merged) | Orchestrator | API full suite after each merge, then once on the final merge; web full suite, lint, typecheck, `npm run build`. |
| **Gate 3** (after integration) | Orchestrator | API full suite; web full suite, lint, typecheck, build; Shahriar's browser check of every course screen on the real API. |

A failing known-flaky class (`BookOrderIT`, `CoursePurchaseIT` are gone after F) is rerun alone with `-ResetDb` before it counts.

## 6. Models

Set by Shahriar when the agents are launched; recorded in ORCHESTRATOR-STATUS.md.

## 7. Rules every agent follows

- Read `contracts.md` and your workstream file before writing code. The contract is the web's `web/src/lib/api/lms/types.ts` plus the
  paths in contracts.md. Do not change a shape. If one is wrong, say so in your report and keep to it.
- Java style: as the existing `offline/` and `exams/` packages (records for DTOs, services with `@Transactional`, `JdbcTemplate` or
  repositories, controllers under `/api/v1/...`, `@PreAuthorize` with `Permissions`). Comments in plain English, as the code around.
- Every staff write is audited (`AuditRecorder`), as the offline pages do.
- Dates: Dhaka days for due dates and locks; instants in UTC.
- Never touch production, the sample or dev databases, or another agent's worktree. Tests use only the runner's database.
