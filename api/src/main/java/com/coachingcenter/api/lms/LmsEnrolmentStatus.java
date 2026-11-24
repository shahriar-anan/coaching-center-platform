package com.coachingcenter.api.lms;

/**
 * An enrolment's standing: COMPLETED (everything paid), ACTIVE (on instalments, nothing due within 3 days), DUE_SOON, OVERDUE (past the
 * due day, inside the grace days, still open), LOCKED (past the grace days), ENDED (access over), REVOKED. Mirrors the TS type.
 */
public enum LmsEnrolmentStatus {

	COMPLETED,
	ACTIVE,
	DUE_SOON,
	OVERDUE,
	LOCKED,
	ENDED,
	REVOKED

}
