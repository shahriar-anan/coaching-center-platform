# U4b: progress

## Decisions (Shahriar, 11 Dec 2026; recorded by the orchestrator)
- D1 (a): list pages (/packages, /courses, /mcq, /written, /exams and course category pages) get the 1024 px column from desktop width up, with a category list beside the grid on /packages and /courses.
- D2 (a): hide Publications, Blog, Media and Resources from the menus and footer (the pages stay).
- D3 (a): cards stay one link, with a "বিস্তারিত দেখুন →" footer bar inside the link.
- D4 (a): footer rebuilt in the theme navy (bg-band), same content.
- D5 (b): header link row with the Exams and Courses panels shown on "/" and, for visitors who are not signed in, on every student page except the sitting page, from xl up.
- D7 (a): the paper on preview and result review is calm (already done in wave 1).

## Done
- Step 1: detail frame: the cover frame gets rounded corners, overflow-hidden and elev-2; buy and enrol cards get an accent top edge and elev-2 on hover; review and teacher cards lift on hover; the favourite star presses and pops when toggled (commit bd90f0e6)
- Step 2: dashboard: nudges and the welcome card get an accent start edge; door cards lift and press, and their icon tiles grow on hover; the live exam card shows a pulsing dot; the shop and offline-activity sections sit inside Reveal (commit 489bf139)
- Step 3: results hub rows get the status stripe (green passed, red failed, grey waiting), a round score badge and lift and press; the result summary score bar grows from 0 on first view (commit cb3a82be). The leaderboard stripe is NOT done, see Needs orchestrator.
- Step 4: course lesson rows get the tint, the bar on hover, and the current lesson keeps its bar and a play mark (commit 26822fa6)
- Step 5: PageHeader band on the results hub, leaderboard, /account, /notices, routine page and my-admission page; the batch link card on my-admission lifts and presses (commit 1b96381a)

## Not done / doubts
- Leaderboard top-three stripe (step 3): not done. components/ui/table.tsx has no row class hook, so the stripe cannot go on the row from this page. See Needs orchestrator.
- Favourite star (step 1): the pop also plays once when the star first appears, because the key is set on mount too. Left as it is; say if it should pop on toggle only.
- Step 1 review card: the write-review panel in student/reviews/review-card.tsx also got the lift. It holds buttons, no link.
- Step 2 live dot: shown only in the live branch of the upcoming-exam card, the one that decides "live" with isLive(). The card has no "about to start" state, so none was added.
- Step 2 PopularSection: left unchanged. home-page.tsx does not render it (only tests import it).
- Step 2 Reveal: wraps ShopDoors and OfflineActivitiesTile. ExamDoors sits on the first screen, so it is not wrapped.
- Step 4 aria-current: the current lesson keeps aria-current="page", the value already there. The brief said "true"; "page" is the right value for a current link and was not changed.
- Step 4: learn-page.tsx has no lesson list. The lesson list is CourseContents, which course-page.tsx renders without currentId, so the current-lesson style shows only where currentId is passed. The learn-page next-lesson link was not changed.
- Step 5: the other link rows (my-admission-page.tsx row around line 292, my-admission/results-section.tsx) were left alone. The brief asks for cards only.
- Step 3 score badge: the badge sits inside the outcome pill, so the pill text is unchanged.

## Needs orchestrator
- components/ui/table.tsx: add an optional row class hook (for example `rowClassName?: (row: T) => string | undefined`, applied to the desktop `tr` and the mobile `li`). Then leaderboard-page.tsx can give the top three rows a start-edge stripe: bg-accent (1st), bg-muted (2nd), bg-warn (3rd). The student's own row keeps its highlight.

## Callers left alone (class clashes)
- student/home/home-page.tsx DoorLink: the existing hover:-translate-y-0.5 and hover:shadow-[var(--card-shadow)] stay beside fx.liftCard (translate-y-1 and shadow-elev-2 on hover). Both set the same translate and shadow properties, so CSS order decides. The icon tile has the existing group-hover:scale-105 beside fx:group-hover:scale-108.
- lms/student/course-contents.tsx link rows: the existing hover:bg-bg stays beside fx.tint (bg-accent/10 on hover). Both set the background on hover.
- student/my-admission/my-admission-page.tsx batch card: the existing hover:-translate-y-0.5 stays beside fx.liftCard, the same translate clash as DoorLink.
