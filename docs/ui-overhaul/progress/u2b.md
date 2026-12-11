# u2b: progress
## Done
- Step 1: Tabs: trigger uses fx-transition; underline bar grows from the centre; pill gets elev-1 and fade-in when selected, and a tint on the not-selected hover (written as a literal `fx:data-[state=inactive]:hover:bg-accent/10`, so the tint does not also colour the selected pill) (commit 72165f84)
- Step 2: SegmentedControl: pill look on each choice (fx-transition, press, shadow and fade when pressed, tint when not); exports `segmentGroupClasses` (the group string) and `segmentClasses(active)` (one choice). (commit d06040b7)
- Step 3: inputs: controlBase gets fx-transition and the focus halo (so every input using it gets both); search icon turns accent when the search box is focused (group on its wrapper). text-, search-, select, textarea, number-, password- and date-time-input all build on controlBase, so none needed its own classes. date-time-input's calendar, time and AM/PM buttons still use transition-colors with no fx classes (not in brief; left alone).
- Step 4: Field: outer div is a group; label turns accent while a field inside it is focused. Steps 3 and 4 are in one commit (commit adf1635a)
- Step 5: Switch: knob transition-transform (duration-150) becomes fx-transition ease-fx-in-out duration-200 (the old duration is dropped so only one duration applies); track transition-colors becomes fx-transition (the allowed swap). The knob moves by translate-x, so fx-transition covers it. (commit 8434089f)
- Step 6: FileDrop: the drag-over state (already tracked as `dragging`) adds fx:border-accent and fx:bg-accent/10; the zone also gets fx-transition. transition-colors is kept beside it because tests/ws9/control-states.test.tsx checks for it (the two cover the same colour properties). (commit 8817d991)
- Step 7: Table: clickable desktop rows get fx-transition, fx.tint and fx.rowBar; clickable phone cards get fx-transition, fx.press and fx.borderAccent (only when a row can be clicked, so a static card does not look pressable). Plain rows untouched. (commit 17f62e8b)
- Step 8: SectionNav: links get fx-transition and fx.tint. The current-item bar (fx.rowBarOn) is not added: the component has no notion of a current item. Its data-state is only done, todo or error. Adding one needs a new prop (for example `current`), which is outside the brief. (commit c3c832d8)
## Not done / doubts
- Table header shadow (sub-step 7.3) skipped: the thead is marked `sticky top-0`, but it sits in an `overflow-x-auto` wrapper with no height limit, so it never scrolls vertically and never sticks. Nothing to attach the scrolled shadow to.
- fx.rowBar draws a `::before` bar on a `<tr>`; `position: relative` on table rows is not reliable in every browser, so the bar may not show in all of them. Check it in a browser.
- fx.tint on clickable rows duplicates the `hover:bg-accent/10` the row already has. Harmless; left as the brief says.
## Needs orchestrator
- SectionNav has no current-item prop, so fx.rowBarOn cannot be applied. If the orchestrator wants it, the callers must pass which section is current, and the component needs a prop for it.
## Callers left alone (class clashes)
- Searched callers of TextInput, Select, Textarea, NumberInput, PasswordInput, SearchInput, DateTimeInput, FileDrop and Switch for shadow, transition, scale, translate and accent classes: none found. Nothing left alone.
