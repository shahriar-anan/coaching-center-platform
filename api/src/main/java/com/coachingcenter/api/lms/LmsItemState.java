package com.coachingcenter.api.lms;

/**
 * What a student may do with an item now (plan section 6): OPEN, SOON (opens at its available-from instant), SIGN_IN (a free item for
 * someone signed out), BUY (a paid item not covered), OVERDUE (locked by an unpaid instalment), ENDED (access over). Mirrors the TS type.
 */
public enum LmsItemState {

	OPEN,
	SOON,
	SIGN_IN,
	BUY,
	OVERDUE,
	ENDED

}
