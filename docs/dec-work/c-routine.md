# Agent C: routine upload, Instructor optional and Word files (PLAN.md Part 1)

Worktree `F:\cc-wt\dec-c`, branch `dec/c-routine`. API and a little web. Read README.md section 3 first, then PLAN.md Part 1.

## Files you own

API (`api/src/main/java/com/coachingcenter/api/offline/`):
- `OfflineRoutineReader.java`
- `OfflineRoutineService.java` (only `upload(...)`, `pdfBytes(...)` and new private helpers next to them)
- `OfflineRoutineDocx.java` (new)
- `api/pom.xml` (one dependency)

API tests:
- `api/src/test/java/com/coachingcenter/api/offline/OfflineRoutineIT.java` (add tests; do not change existing assertions)
- `api/src/test/java/com/coachingcenter/api/offline/OfflineRoutineDocxTest.java` (new)
- `api/src/test/resources/fixtures/routine/20th BJS Foundation Batch- DECEMBER. - 02 Batch.pdf` and `.docx` (copy them from `docs/offline-admission/` in your worktree; same file names)

Web:
- `web/src/components/staff/offline/routine-upload-dialog.tsx`
- `web/src/lib/api/exam/offline-batch-pay.ts` (only `routineFileProblem` and its type)
- `web/src/i18n/messages/en/batchPay.ts`, `web/src/i18n/messages/bn/batchPay.ts` (the `upload` texts only)
- `web/tests/batch-pay/routine-day.test.tsx` (only if a text it checks changed) and `web/tests/dec-c/routine-file.test.ts` (new)

`docs/dec-work/progress/c.md`.

Do not touch `OfflineRoutineStudentCopy`, `OfflineRoutineRules`, `OfflineRoutineMatcher`, the controller, migrations or the exam-routine reading (`examRows`).

## Facts (checked 4 Dec)

- `OfflineRoutineReader.header(runs)` looks for a line with all six labels from `labelOf`: date, day, subject, instructor, topics/topic, time. Column constants: `DATE=0, DAY=1, SUBJECT=2, INSTRUCTOR=3, TOPICS=4, TIME=5`. `Header` keeps `bounds[5]` (midpoints between the six label centres) and `column(x)` returns 0..5 by position. `finish()` uses `header.bounds[2]` and `header.bounds[3]` as the Instructor cell's left and right edges, and `row.instructor` for the name boxes.
- If `header` is null, `read` tries `examRows` (exam batch routine), else refuses with `FORMAT_MESSAGE`.
- The December file's header is Date, Day, Subject, **Lecture**, Time (no Instructor). The November file (`fixtures/routine/20th BJS Foundation Batch- NOVEMBER.pdf`, used by `OfflineRoutineIT` as `SAMPLE`) has all six and must read exactly as before.
- At confirm, `OfflineRoutineService` reads the stored original again (`OfflineRoutineReader.read(original)`) and makes the student copy from those rows. So a PDF we draw in the standard six-column layout goes through confirm with no change.
- `upload(...)`: `pdfBytes(file)` checks the `%PDF-` magic and size; `uploads.store(file, MAX_ROUTINE_BYTES)` stores the uploaded file as it came; `files.save(name, "application/pdf", stream, length, max)` stores bytes we made (used for the student copy).
- Web: `routineFileProblem(file)` (in `offline-batch-pay.ts`) refuses anything not named `.pdf` or without the `%PDF-` bytes, **before** the request is sent; the dialog's `<input accept="application/pdf,.pdf">`.

## Step 1 (Part A): Instructor optional, "Lecture" accepted

1. `labelOf`: add `"lecture"`, `"lectures"` → `TOPICS`.
2. `header(runs)`: Date, Day, Subject, Topics and Time are required; Instructor is optional. The labels found must still be in left-to-right order (Date < Day < Subject < [Instructor] < Topics < Time); otherwise return null as today.
3. `Header`: keep the logical column of each label found. Store `int[] columns` (logical ids in position order, length 5 or 6) and `float[] bounds` (length `columns.length - 1`). `column(x)` returns the **logical** id (`columns[i]`), so callers keep using `DATE`, `TOPICS` etc. `spans(...)` uses the new bounds. Add `boolean hasInstructor()`, and `float instructorLeft()` / `instructorRight()` that give the bounds on each side of the Instructor column.
4. `finish()`: when `!header.hasInstructor()`, the cell is `null` and `names` is empty (nothing to paint), and the instructor text is `""`. When it has one, use `instructorLeft()` / `instructorRight()` instead of `bounds[2]` / `bounds[3]`. The "merged" test must use the same two edges.
5. Update the class Javadoc: the header needs Date, Day, Subject, Topics (or Lecture) and Time; Instructor is optional (4 Dec 2026).

Compile (`dec-mvn.ps1 -Agent C -Goal test-compile`). Commit: "Routine reader: Instructor column optional, Lecture read as Topics".

## Step 2 (Part A tests, written not run)

Copy the two December fixtures. In `OfflineRoutineIT`, add, in the style of the existing upload tests (read how `SAMPLE` is uploaded and checked):
- The December PDF uploads as a preview (201), with rows, every row's instructor text empty, and no "unmatched name" in the preview. The first row is date `2026-12-05`, subject `Limitation Act`, topic `Lecture-01`, start `15:45`. A row for `2026-12-05` with subject `Penal Code` and topic `Lecture-01` exists.
- The December routine can be confirmed, and the student copy (`GET /api/v1/offline-routines/{id}/student.pdf`) is a PDF.
- A PDF with the Instructor column present but every Instructor cell empty uploads (make it with the test's existing `textPdf` helper style, or draw a small table like the existing tests do; read the file for a helper first).
- The November sample still gives the same rows as the existing test expects (the existing test covers it; do not change it).

Commit: "Tests: routine without an Instructor column".

## Step 3 (Part B): Word files

1. `api/pom.xml`, next to pdfbox: `org.apache.poi:poi-ooxml:5.4.1`.
2. New `OfflineRoutineDocx` (package-private, final, like the reader), with:
   - `static boolean isDocx(byte[] bytes)`: starts with `PK\u0003\u0004` and the zip has an entry `word/document.xml` (read with `java.util.zip.ZipInputStream`, stop at the first match).
   - `static boolean isOldDoc(byte[] bytes)`: starts with `D0 CF 11 E0 A1 B1 1A E1`.
   - `static byte[] toPdf(byte[] docx, String title)`:
     a. Open with `XWPFDocument`. Find the first table (`document.getTables()`) whose first row's cell texts, each trimmed and lower-cased with spaces removed, contain date, day, subject, time and one of topics/topic/lecture/lectures (instructor optional). None → throw the reader's format error (`OfflineRoutineReader.FORMAT_MESSAGE`, same `ApiException` as `format()`; make `format()` package-visible if needed).
     b. Map each header cell to a logical column. For every later row, take each cell's text (`cell.getText()`, trimmed, internal whitespace collapsed to one space) into its column; missing cells are blank. Skip rows where every cell is blank.
     c. If any text has a character Helvetica (WinAnsi) cannot encode (test with `PDType1Font`'s `encode` in a try/catch, or check each char is in `WinAnsiEncoding`), throw `ApiException(VALIDATION_FAILED, 400)` with the field error on `file`: "This Word file has text the system cannot read yet (for example Bangla in the table). Save it as PDF and upload the PDF."
     d. Draw with PDFBox: A4 landscape, margin 36 pt, `Standard14Fonts.FontName.HELVETICA` 9 pt (header `HELVETICA_BOLD`). Title line at the top: `"SYMAM LAW · " + title + " · Routine"`, in a size that fits (use "-" if the middle dot cannot be encoded). Then the header row with exactly `Date`, `Day`, `Subject`, `Instructor`, `Topics`, `Time` (always six, so the reader finds them), then one line per row, 16 pt apart. Column widths fixed: Date 70, Day 70, Subject 150, Instructor 130, Topics 200, Time 90 (pt). Text that does not fit its column is cut at the width (no wrapping: a second line would be read as part of the row only in some columns). Draw thin grid lines like a table. A new page when the next row would pass the bottom margin; **do not repeat the header on later pages** (the reader treats all later pages as body).
     e. Return the PDF bytes.
3. `OfflineRoutineService.upload(...)`: read the bytes once (keep the size check). If PDF → as today. Else if `isDocx` → `bytes = OfflineRoutineDocx.toPdf(bytes, batch.getNameEn())` and continue with the same code; store the **drawn** PDF with `files.save(<upload name with .docx replaced by .pdf>, "application/pdf", ...)` instead of `uploads.store(file, ...)`, and fill `originalFile`, `originalName`, `originalByteSize` from that stored file. Else if `isOldDoc` → field error on `file`: "This is an old Word file (.doc). Save it as .docx or PDF and upload it again." Else → field error on `file`: "This file is not a PDF or a Word (.docx) file." The empty-file message becomes "Choose the routine PDF or Word file." Rename `pdfBytes` to `routineBytes` and keep its other checks.
4. Javadoc on `upload`: a Word file is drawn as a plain PDF on upload and handled as a PDF from then on; the .docx is not kept (4 Dec 2026).

Compile. Commit: "Routine upload: Word (.docx) files, drawn as a plain PDF and read as one".

## Step 4 (Part B tests, written not run)

- `OfflineRoutineDocxTest` (unit): the December .docx gives a PDF that `OfflineRoutineReader.read` reads with the same number of rows as there are non-blank table rows in the .docx (27; the .docx has 28 rows including the header), first row `05-12-2026`, `Limitation Act`, `Lecture-01`; `isDocx` is true for it and false for the December PDF; a tiny .docx made in the test with `XWPFDocument` whose table has a Bangla cell is refused with the message above; a .docx with no matching table is refused with the format message.
- `OfflineRoutineIT`: uploading the December .docx (content type `application/vnd.openxmlformats-officedocument.wordprocessingml.document`) gives 201 and a preview; `GET .../original.pdf` returns a PDF; confirm works. An old-.doc magic file gives 400 with the .doc message; a text file gives 400.

Commit: "Tests: Word routine upload".

## Step 5: web

1. `offline-batch-pay.ts` `routineFileProblem`: accept a file named `.pdf` or `.docx` (or type `application/pdf` / `application/vnd.openxmlformats-officedocument.wordprocessingml.document`). For PDF keep the `%PDF-` byte check; for .docx check the first bytes are `50 4B 03 04`. Return `"notPdf"` (keep the name, it is used by the dialog) for anything else, `"tooLarge"` as today.
2. Dialog: `accept="application/pdf,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx"`.
3. Texts (`upload` object), en and bn, natural wording:
   - `file`: "Routine (PDF or Word)" / bn in the same style as the current Bangla label
   - `fileHint`: "A PDF or Word (.docx) file of at most 20 MB." / bn
   - `errors.file`: "Choose the routine PDF or Word file." / bn
   - `errors.notPdf`: "This is not a PDF or Word (.docx) file. Save the routine as PDF or .docx and choose it again." / bn
   Read the current Bangla strings first and keep their words for "routine", "PDF" and "file".
4. `web/tests/dec-c/routine-file.test.ts`: `routineFileProblem` accepts a small Blob-based `File` named `r.pdf` starting with `%PDF-`, accepts `r.docx` starting with `PK\x03\x04`, refuses `r.doc` and `r.txt`, refuses a 21 MB file. If `routine-day.test.tsx` checks a text you changed, update that expectation only.

Type-check and lint the web files. Commit: "Routine upload dialog: PDF or Word files".

## Done

Final report per README section 3 rule 13. Say plainly which expected values in the tests you took from this brief and could not check by running.
