package com.coachingcenter.api.lms;

import java.util.UUID;

import org.springframework.stereotype.Component;

/** Does nothing: no course grants exam access until the money and access area supplies an implementation with {@code @Primary}. */
@Component
public class LmsExamGrantsDefault implements LmsExamGrants {

	@Override
	public void grantForEnrolment(UUID enrolmentId) {
	}

	@Override
	public void ensureFreeGrant(UUID studentId, UUID itemId) {
	}

	@Override
	public void sync(UUID enrolmentId) {
	}

}
