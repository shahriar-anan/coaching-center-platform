# u4c: progress
## Done
- Step 1: AuthSplit brand panel (`app/(auth)/_components/auth-split.tsx`) and keys `auth.split.point1` to `point3` in en and bn (commit 11b08717)
- Step 2: `layout.tsx` wraps the student branch's children in `AuthSplit` inside `StudentShell`; staff branch untouched (commit pending)
- Step 3: checked the auth pages. None sets its own `max-w-*`, `mx-auto` or `min-h-*`, so the cards fill the right column unchanged. Phones: the panel is `hidden` below `lg` and the form column keeps `min-w-0`, so the phone layout is the same as before. No page edits needed.
- Step 4: Card shadow noted below (no edit to pages).
## Not done / doubts
- The points use the English text from the brief as given. The closest landing phrase is `landing.step3Body` ("See your score and the merit list after the exam."), which was not adopted.
- Not checked in a browser (no dev server run, per brief).
## Needs orchestrator
- Card shadow (step 4): the student site's `Card` gets its shadow from `--card-shadow`, which is empty on the student site, so the sign-in cards have no shadow beside the navy panel. The cards are not links, so `fx:shadow-elev-2` (a hover state) would not fit them. A resting `shadow-elev-1` on the student auth cards would suit better, but that is a `Card` or page change outside my list.
## Callers left alone (class clashes)
- (none)
