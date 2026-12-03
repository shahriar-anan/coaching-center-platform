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

## Step 3: Word (.docx) routine upload (done, compiled)
- `api/pom.xml`: `org.apache.poi:poi-ooxml:5.4.1` (resolved; jar present in the local repository).
- New `OfflineRoutineDocx`: `isDocx` (zip with `word/document.xml`), `isOldDoc`, `toPdf(bytes, title)`. Reads the first table whose header has Date, Day, Subject, Topics (or Lecture) and Time through `OfflineRoutineReader.labelOf`; refuses Bangla or other characters Helvetica cannot draw with the field error on `file`; no matching table gives the reader's format message.
- `OfflineRoutineReader`: `labelOf` and `format()` made package-visible (no logic change).
- `OfflineRoutineService`: `pdfBytes` became `routineBytes` (PDF or .docx; old .doc and other files get their own messages); a Word file is drawn with `OfflineRoutineDocx.toPdf` and stored with `files.save` under the name with .pdf in place of .docx. `upload` javadoc updated.

Deliberate deviations from the brief (for the orchestrator to check):
1. Row pitch is 22 points, not 16. The reader joins a line that is less than 20 points below the row above into that row (`ROW_BREAK`), so 16 would merge every row into one.
2. The text of a cell is not cut at the column's own edges. The reader sets the column bounds at the midpoints between label centres, so each cell's text is kept between the two dividers of its column (`zoneLeft` / `zoneRight`), otherwise a long text would be read as crossing a column. The brief's widths are used for the label centres.
3. A drawn table's Instructor cell is painted by the student copy like any PDF's, and is empty when the Word table has no Instructor column (the reader gives it no cell then).

## Step 4: Word tests (done, not run)
- New `OfflineRoutineDocxTest` (unit): the December .docx drawn and read back (row count equals the non-blank body rows of the .docx, computed in the test, not the 27 in the brief; first row 05-12-2026, Limitation Act, Lecture-01 as the brief says); `isDocx` and `isOldDoc` by content; a Bangla cell refused with the "Save it as PDF" field error; a .docx with no matching table refused with the format message.
- `OfflineRoutineIT`: `theDecemberWordFileUploadsAsAPreviewAndConfirmsAsAPdf` (201, preview, original is a PDF, confirm) and `anOldWordFileAndATextFileAreRefusedAndNothingIsSaved` (400 with the .doc message and the text-file message, nothing saved).
- Test-compile passed (exit 0). Not run.

## Step 5: web upload dialog accepts Word files (done; tsc and eslint pass)
- `offline-batch-pay.ts`: `routineFileProblem` accepts `.pdf` (as before, %PDF- check) and `.docx` (by name or type; first bytes PK\x03\x04); `notPdf` and `tooLarge` as before. A `WORD_TYPE` constant added above it.
- `routine-upload-dialog.tsx`: `accept` adds the .docx type and extension; doc comment updated.
- `en/batchPay.ts` and `bn/batchPay.ts` (upload texts only): `file`, `fileHint`, `errors.file`, `errors.notPdf`.
- `tests/batch-pay/routine-day.test.tsx`: the file input is found by its new label ("Routine (PDF or Word)"); only that expectation changed.
- New `tests/dec-c/routine-file.test.ts`: PDF accepted, .docx accepted, .doc and .txt refused by name, 21 MB refused. Not run.
- `npx tsc --noEmit -p .` exit 0; `npx eslint` on the changed files exit 0.
