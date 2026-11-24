package com.coachingcenter.api.lms;

/** How long an enrolment lasts: no end, a fixed last day, or a number of days from enrolment. Mirrors {@code LmsAccessKind}. */
public enum LmsAccessKind {

	NONE,
	FIXED_DATE,
	DAYS

}
