# Notifications update: student notices and staff notifications

Decided 14 Dec 2026. Branch `feat/ui-overhaul`.

## Decisions

1. A student sees a tab only for an area they have business with. A student who only bought a course gets a Courses tab, not Exams, Offline or Books.
2. A shared staff task clears for every staff member when any one of them finishes it.
3. No staff email.
4. Wishlist is for students only (done, `5a245f24`).

## This release

### 1. Tabs by area

The API names each notice's area; the web only shows the tabs the API lists.

| Student tab | Kinds | Shown when the student |
|---|---|---|
| All | everything | always |
| Results | MCQ_SCORE, WRITTEN_RESULT, OFFLINE_RESULT_* | has a result notice |
| Exams | exam, access and installment kinds (and any kind not listed elsewhere) | has an exam notice, purchase or grant |
| Courses | COURSE_* except COURSE_ANNOUNCEMENT | has a course enrolment or course notice |
| Offline | ADMISSION_*, OFFLINE_FEE_*, BATCH_ROUTINE_UPDATED | has an offline admission or offline notice |
| Books | BOOK_* | has a book order or book notice |
| Announcements | ANNOUNCEMENT, COURSE_ANNOUNCEMENT | has an announcement |

Staff tabs: All · Unread · Needs action · Installments · Pay and marking · Offline · Courses · Bookstore. An area tab shows only when the person has a notification in it; All and Unread always show.

### 2. Staff tasks clear themselves

`V119`: `staff_notifications.task_key` and `done_at`. A task notification carries a task key; finishing the task sets `done_at` and `read_at` on every copy.

| Task | Finished when |
|---|---|
| Review an admission form | marked ready, sent back, closed or deleted |
| Onboard a ready admission | onboarded, returned to review, sent back, closed or deleted |
| Approve an offline payment | approved or rejected |
| Finalize a payment correction | finalized or rejected |
| Approve course changes | published or discarded |
| Answer a course question | answered, hidden or deleted |
| Review a course payment | reviewed or voided |
| New book order | the order moves to another status |
| Low book stock | the count is above the low level again |

Money reminders (salary, installment, overdue fee, unpaid marking) stay as information: they are read, not finished.

Notifications created before this release have no task key. They behave as today.

### 3. Bell preview

Both bells open a short list of the latest six, with mark read and "See all". Web only.

## Later, not in this release

- Built: nightly clean-up (`NoticeCleanupJob`, 03:40 Dhaka). Read notices go after 6 months, finished staff tasks after 3 months.
  Unread rows and open tasks stay. Also kept: announcement notices (the staff list counts them), written results, offline fee
  reminders and notices of exams still open (their key stops a job writing them again).
- Student notices stored as kind and payload instead of one column per feature.
- Student email choices, after Brevo delivery works.
- One announcement form for all audiences.
