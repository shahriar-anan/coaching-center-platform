package com.coachingcenter.api.lms;

import java.util.List;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** The notices that nothing has implemented yet: each call is logged and nothing is sent. The notices area replaces it with {@code @Primary}. */
@Component
public class LmsNoticesDefault implements LmsNotices {

	private static final Logger log = LoggerFactory.getLogger(LmsNoticesDefault.class);

	@Override
	public void enrolled(UUID enrolmentId) {
		log.debug("LMS notice enrolled {} (no implementation)", enrolmentId);
	}

	@Override
	public void paymentReceived(UUID paymentId) {
		log.debug("LMS notice paymentReceived {} (no implementation)", paymentId);
	}

	@Override
	public void instalmentDueSoon(UUID enrolmentId, int seq) {
		log.debug("LMS notice instalmentDueSoon {} part {} (no implementation)", enrolmentId, seq);
	}

	@Override
	public void instalmentDueToday(UUID enrolmentId, int seq) {
		log.debug("LMS notice instalmentDueToday {} part {} (no implementation)", enrolmentId, seq);
	}

	@Override
	public void instalmentOverdue(UUID enrolmentId, int seq) {
		log.debug("LMS notice instalmentOverdue {} part {} (no implementation)", enrolmentId, seq);
	}

	@Override
	public void locked(UUID enrolmentId) {
		log.debug("LMS notice locked {} (no implementation)", enrolmentId);
	}

	@Override
	public void unlocked(UUID enrolmentId) {
		log.debug("LMS notice unlocked {} (no implementation)", enrolmentId);
	}

	@Override
	public void accessEnding(UUID enrolmentId) {
		log.debug("LMS notice accessEnding {} (no implementation)", enrolmentId);
	}

	@Override
	public void newItems(UUID courseId, List<UUID> itemIds) {
		log.debug("LMS notice newItems {} ({} items, no implementation)", courseId, itemIds.size());
	}

	@Override
	public void questionAsked(UUID questionId) {
		log.debug("LMS notice questionAsked {} (no implementation)", questionId);
	}

	@Override
	public void questionAnswered(UUID questionId) {
		log.debug("LMS notice questionAnswered {} (no implementation)", questionId);
	}

	@Override
	public void announcement(UUID announcementId) {
		log.debug("LMS notice announcement {} (no implementation)", announcementId);
	}

	@Override
	public void courseChangesWaiting(UUID courseId) {
		log.debug("LMS notice courseChangesWaiting {} (no implementation)", courseId);
	}

	@Override
	public void paymentToReview(UUID paymentId) {
		log.debug("LMS notice paymentToReview {} (no implementation)", paymentId);
	}

}
