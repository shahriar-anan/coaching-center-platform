package com.coachingcenter.api.lms;

import java.util.UUID;

/**
 * The exam grants a course gives (plan section 6, rule 5). The money and access area (M) implements it and marks its implementation
 * {@code @Primary}; the default, {@link LmsExamGrantsDefault}, does nothing. Each method takes ids only.
 */
public interface LmsExamGrants {

	/** A paid exam item of the enrolment's course gets its grant: one per exam or package, with the enrolment's end (unless one is held). */
	void grantForEnrolment(UUID enrolmentId);

	/** A free-in-course exam was opened by a signed-in student: give the grant, once. */
	void ensureFreeGrant(UUID studentId, UUID itemId);

	/** After a payment, void, refund, revoke or extension: revoke or restore the course's own grants of the enrolment. */
	void sync(UUID enrolmentId);

}
