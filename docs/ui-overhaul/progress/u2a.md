# u2a: progress
## Done
- Step 1: Button: fx-transition base, lift/press/tint/borderAccent per variant, disabled no-lift, trailingIcon prop (commit 592afed9)
- Step 2: IconButton: fx-transition, fx.tint, fx.pressIcon (this commit)
## Not done / doubts
- Secondary and ghost: `hover:bg-bg` (existing) and `fx.tint` (`fx:hover:bg-accent/10`) both set background on hover; which wins depends on CSS order. Left as the brief says; the tint may not show on those two variants. Not changed, to keep existing classes.
## Needs orchestrator
- (none yet)
## Callers left alone (class clashes)
- (none yet)
