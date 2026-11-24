package com.coachingcenter.api.lms;

/** The state of one instalment on an enrolment's standing (plan section 7). Mirrors {@code LmsInstalmentState}. */
public enum LmsInstalmentState {

	PAID,
	PART_PAID,
	DUE_SOON,
	DUE,
	OVERDUE,
	UPCOMING

}
