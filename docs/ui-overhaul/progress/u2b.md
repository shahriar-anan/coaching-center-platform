# u2b: progress
## Done
- Step 1: Tabs: trigger uses fx-transition; underline bar grows from the centre; pill gets elev-1 and fade-in when selected, and a tint on the not-selected hover (written as a literal `fx:data-[state=inactive]:hover:bg-accent/10`, so the tint does not also colour the selected pill) (commit 72165f84)
- Step 2: SegmentedControl: pill look on each choice (fx-transition, press, shadow and fade when pressed, tint when not); exports `segmentGroupClasses` (the group string) and `segmentClasses(active)` (one choice). (commit d06040b7)
- Step 3: inputs: controlBase gets fx-transition and the focus halo (so every input using it gets both); search icon turns accent when the search box is focused (group on its wrapper). text-, search-, select, textarea, number-, password- and date-time-input all build on controlBase, so none needed its own classes. date-time-input's calendar, time and AM/PM buttons still use transition-colors with no fx classes (not in brief; left alone).
- Step 4: Field: outer div is a group; label turns accent while a field inside it is focused. Steps 3 and 4 are in one commit (commit adf1635a)
- Step 5: Switch: knob transition-transform (duration-150) becomes fx-transition ease-fx-in-out duration-200 (the old duration is dropped so only one duration applies); track transition-colors becomes fx-transition (the allowed swap). The knob moves by translate-x, so fx-transition covers it. (commit 8434089f)
- Step 6: FileDrop: the drag-over state (already tracked as `dragging`) adds fx:border-accent and fx:bg-accent/10; the zone also gets fx-transition. transition-colors is kept beside it because tests/ws9/control-states.test.tsx checks for it (the two cover the same colour properties). Commit pending.
## Not done / doubts
## Needs orchestrator
## Callers left alone (class clashes)
