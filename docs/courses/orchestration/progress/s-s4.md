# S4: integration gaps G5 and Q4 (agent S4, 30 Nov 2026)

## Built

- **G5, staff file route** (`LmsUploadService.openForStaff`, route `GET /api/v1/staff/lms/files/{storedName}`). An Instructor (role
  INSTRUCTOR, no LMS_EDIT) reads a stored file only when some course names their instructor profile in its live version or its staged
  draft, and the live or staged draft of that same course holds the file (as its cover, its routine PDF, a material PDF or an
  attachment). Otherwise 403 `ACCESS_DENIED`. Every other LMS_READ user keeps today's rule (any file). The check reads the drafts
  through `LmsDrafts`; `LmsUploadService` gained that dependency.
- **Q4, exam options `q`** (`LmsExamOptionService.options`). The `q` filter (English or Bangla title, case-insensitive, wildcards escaped,
  at most 100 per kind) was already in S3. This slice adds the ordering: with a search, the newest first (`created_at` desc, then
  title); without a search (absent or blank `q`) the title order is unchanged.

## Tests

Runner: `lms-mvn.ps1 -Agent S -ResetDb -Tests "LmsUploadIT,LmsExamOptionsIT"` (first Maven run of this worktree, so `-ResetDb`).
Results from the surefire reports:

- `LmsUploadIT`: 8 run, 0 failures, 0 errors (7 existing, 1 new: `anInstructorReadsOnlyTheFilesOfCoursesTheyTeach`).
- `LmsExamOptionsIT`: 4 run, 0 failures, 0 errors (3 existing, 1 new: `aSearchListsTheNewestFirstAndMatchesBanglaAndUpperCase`).

The new Instructor test covers: a file of a course that names the profile live (a material); a file of a course that names the profile
only in its staged draft (routine); 403 on another course's file; 403 on an orphan file; 200 for a System Admin on both of those.

Not re-run: `LmsCourseDraftIT` and the other S classes. `LmsUploadService` gained a constructor argument (Spring wiring only; no code
constructs it by hand); draft checks and the upload path are unchanged.

## Open questions

1. **Q4 ordering.** Contract 9.2 says "newest first" and also "without `q` the answer is unchanged". I read it as: newest first only
   when `q` is given; title order otherwise (what the code did). "Newest" is `created_at`. If Shahriar meant newest first for every
   call, the no-`q` answer changes; say so and I will switch it.
2. **Instructor photos.** A photo is not held by any course draft (it sits on the instructor profile). So an Instructor gets 403 on a
   photo through the staff route. Photos are public images (`/api/v1/public/lms/files/...`, no sign-in), so the editor should show them
   by that URL. Nothing to change unless the web uses the staff path for photos.
3. **Orphan files.** A PDF that no draft holds any more (replaced or removed) is refused to an Instructor and still readable by LMS_EDIT
   users, as before. No cleanup change (old files are still on disk, as in S1/S2).
