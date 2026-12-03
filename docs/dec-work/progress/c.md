# Agent C progress (routine upload, PLAN.md Part 1)

## Step 1: Instructor optional, "Lecture" accepted (done)
- `OfflineRoutineReader`: `labelOf` takes lecture/lectures as TOPICS; `header` needs Date, Day, Subject, Topics and Time, Instructor optional; `Header` keeps the logical columns found (`columns`) and their `bounds`; `hasInstructor`, `instructorLeft`, `instructorRight`; `finish` gives a null cell and no names when there is no Instructor column.
- Compiled with `dec-mvn.ps1 -Agent C -Goal test-compile` (quiet, classes written, no errors).

## Needs orchestrator
- The December fixtures (`20th BJS Foundation Batch- DECEMBER. - 02 Batch.pdf` and `.docx`) are not in this worktree. They are only in `F:\coaching-center-platform\docs\offline-admission\` (untracked there). Step 2 needs them copied into `api/src/test/resources/fixtures/routine/`.

## Step 2: tests for the routine without an Instructor column (done, not run)
- `OfflineRoutineIT`: `theDecemberRoutineWithoutAnInstructorColumnIsReadAsAPreview`, `theDecemberRoutineIsConfirmedAndItsStudentCopyIsAPdf`, `aRoutineWithAnEmptyInstructorColumnUploadsWithNoInstructors` (new helpers `december()`, `tablePdf`, `cell`). Existing assertions unchanged.
- Fixtures copied into `api/src/test/resources/fixtures/routine/` from `F:\coaching-center-platform\docs\offline-admission\` (the December PDF and .docx). The `.docx` is used in step 3.
- Test-compile passed (exit 0). Expected values from the brief (first row 2026-12-05, Limitation Act, Lecture-01, 15:45; Penal Code row) are not checked by running.
