# U4b: progress

## Decisions (Shahriar, 11 Dec 2026; recorded by the orchestrator)
- D1 (a): list pages (/packages, /courses, /mcq, /written, /exams and course category pages) get the 1024 px column from desktop width up, with a category list beside the grid on /packages and /courses.
- D2 (a): hide Publications, Blog, Media and Resources from the menus and footer (the pages stay).
- D3 (a): cards stay one link, with a "বিস্তারিত দেখুন →" footer bar inside the link.
- D4 (a): footer rebuilt in the theme navy (bg-band), same content.
- D5 (b): header link row with the Exams and Courses panels shown on "/" and, for visitors who are not signed in, on every student page except the sitting page, from xl up.
- D7 (a): the paper on preview and result review is calm (already done in wave 1).

## Done
- Step 1: detail frame: cover frame lifts to elev-2 with rounded corners; buy and enrol cards get an accent top edge and elev-2 on hover; review and teacher cards lift on hover; favourite star presses and pops when toggled (commit bd90f0e6)

## Not done / doubts
- The favourite star also pops once when it first appears (the key is set on mount too). Left as it is; say if the pop should happen on toggle only.
- The Done list used to carry a line about staff-sidebar.tsx (commit 0f5637d3). That is the U5 agent's work, not this agent's, so it was removed from this file.
- Step 1 review card: the write-review panel in `student/reviews/review-card.tsx` also got the lift (it holds buttons, no link).

## Needs orchestrator
- (none yet)

## Callers left alone (class clashes)
- (none yet)
