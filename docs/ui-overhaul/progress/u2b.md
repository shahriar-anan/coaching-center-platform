# u2b: progress
## Done
- Step 1: Tabs: trigger uses fx-transition; underline bar grows from the centre; pill gets elev-1 and fade-in when selected, and a tint on the not-selected hover (written as a literal `fx:data-[state=inactive]:hover:bg-accent/10`, so the tint does not also colour the selected pill) (commit 72165f84)
- Step 2: SegmentedControl: pill look on each choice (fx-transition, press, shadow and fade when pressed, tint when not); exports `segmentGroupClasses` (the group string) and `segmentClasses(active)` (one choice). Commit pending.
## Not done / doubts
## Needs orchestrator
## Callers left alone (class clashes)
