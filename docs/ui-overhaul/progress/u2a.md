# u2a: progress
## Done
- Step 1: Button: fx-transition base, lift/press/tint/borderAccent per variant, disabled no-lift, trailingIcon prop (commit 592afed9)
- Step 2: IconButton: fx-transition, fx.tint, fx.pressIcon (commit f62dc3e8)
- Step 3: Card: link form lifts, presses and slides its chevron; new prop `interactive` for a non-link card (commit 8b2adfa4)
- Step 4: ListRow: fx-transition, group, rowBar and press on the row link; chevron slides (this commit)
## Not done / doubts
- Secondary and ghost Button: `hover:bg-bg` (existing) and `fx.tint` (`fx:hover:bg-accent/10`) both set background on hover; which wins depends on CSS order. Left as the brief says; the tint may not show on those two variants. Not changed, to keep existing classes.
- Card link form: the surface has `shadow-[var(--card-shadow)]` at rest and `fx:hover:shadow-elev-2` from liftCard; same CSS-order question. Rest shadow unchanged, as the brief says.
## Needs orchestrator
- (none yet)
## Callers left alone (class clashes)
- staff exam-row.tsx (Button secondary, `hover:border-accent hover:text-accent`): sets the same accent border that fx.borderAccent sets, so no visible clash. Left alone.
