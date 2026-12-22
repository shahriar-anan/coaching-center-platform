package com.coachingcenter.api.lms.money;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsEnrolmentStatus;
import com.coachingcenter.api.lms.LmsErrors;
import com.coachingcenter.api.lms.LmsPaymentOption;
import com.coachingcenter.api.lms.LmsStanding;

/**
 * What a student pays for an order today (plan section 7, and the POST rules of the preview store). The amount is worked out here and
 * fixed on the order; nothing about the price or the option changes it afterwards.
 */
@Component
class LmsOrderQuote {

	private static final Set<String> PURPOSES = Set.of(LmsOrderRequest.FULL, LmsOrderRequest.INSTALMENT, LmsOrderRequest.BALANCE);

	private final JdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final LmsEnrolmentReader enrolments;

	private final Clock clock;

	LmsOrderQuote(JdbcTemplate jdbc, LmsDrafts drafts, LmsEnrolmentReader enrolments, Clock clock) {
		this.jdbc = jdbc;
		this.drafts = drafts;
		this.enrolments = enrolments;
		this.clock = clock;
	}

	/**
	 * The order the request makes. A FULL purchase, or an INSTALMENT with an option, is a first purchase; an INSTALMENT without an option
	 * or a BALANCE pays on the enrolment the student already has. Refusals are the {@code courses.errors} keys of the preview store.
	 */
	Quote quote(UUID studentId, LmsOrderRequest request, LocalDate today, Instant now) {
		if (request.courseId() == null || request.purpose() == null || !PURPOSES.contains(request.purpose())) {
			throw validationFailed();
		}
		boolean firstPurchase = LmsOrderRequest.FULL.equals(request.purpose())
				|| (LmsOrderRequest.INSTALMENT.equals(request.purpose()) && request.optionId() != null);
		// An archived course takes no new students, but its students keep paying their parts (plan section 9).
		Titles course = firstPurchase ? courseOnSale(request.courseId()) : courseOfStudents(request.courseId());
		LmsCourseDraft live = drafts.liveCourse(request.courseId());
		Optional<LmsEnrolmentReader.Enrolment> enrolment = enrolments.liveOf(studentId, request.courseId());
		if (firstPurchase) {
			return buyFirst(course, live, request, enrolment, today, now);
		}
		return laterPart(course, request, enrolment);
	}

	private Quote buyFirst(Titles course, LmsCourseDraft live, LmsOrderRequest request,
			Optional<LmsEnrolmentReader.Enrolment> enrolment, LocalDate today, Instant now) {
		if (enrolment.isPresent() && enrolments.standingOf(enrolment.get()).status() != LmsEnrolmentStatus.ENDED) {
			throw LmsErrors.refuse("alreadyEnrolled");
		}
		BigDecimal price = live.price() == null ? BigDecimal.ZERO : live.price();
		if (price.signum() <= 0) {
			throw LmsErrors.refuse("freeCourse");
		}
		boolean inForce = LmsStanding.discountActive(live.discountPercent(), live.discountAmount(), live.discountEndsAt(), now);
		if (LmsOrderRequest.FULL.equals(request.purpose())) {
			// The course discount applies to full payment only (plan F3).
			Integer percent = inForce ? live.discountPercent() : null;
			BigDecimal off = inForce ? live.discountAmount() : null;
			BigDecimal amount = LmsStanding.discounted(price, percent, off).setScale(2, RoundingMode.HALF_UP);
			Integer shown = inForce ? LmsStanding.shownPercent(percent, off, price, amount) : null;
			return new Quote(request.courseId(), course.titleEn(), course.titleBn(), request.purpose(), null, amount,
					price.setScale(2, RoundingMode.HALF_UP), shown, List.of(new LmsStanding.Part(1, amount, today)), null);
		}
		LmsPaymentOption option = live.paymentOptions().stream()
			.filter(candidate -> candidate.id() != null && candidate.id().equals(request.optionId()))
			.findFirst()
			.orElseThrow(LmsOrderQuote::notFound);
		// Instalments are never discounted, so the quote has no discount percent.
		LmsStanding.ResolvedOption resolved = LmsStanding.resolveOption(option, null, today);
		if (!resolved.available() || resolved.parts().isEmpty()) {
			throw LmsErrors.refuse("optionGone");
		}
		BigDecimal amount = resolved.parts().get(0).amount().setScale(2, RoundingMode.HALF_UP);
		return new Quote(request.courseId(), course.titleEn(), course.titleBn(), request.purpose(), option.id(), amount,
				price.setScale(2, RoundingMode.HALF_UP), null, resolved.parts(), null);
	}

	private Quote laterPart(Titles course, LmsOrderRequest request, Optional<LmsEnrolmentReader.Enrolment> enrolment) {
		if (enrolment.isEmpty()) {
			throw LmsErrors.refuse("notEnrolled");
		}
		LmsEnrolmentReader.Enrolment own = enrolment.get();
		LmsStanding.Standing standing = enrolments.standingOf(own);
		if (standing.nextDue() == null) {
			throw LmsErrors.refuse("nothingDue");
		}
		BigDecimal amount = LmsOrderRequest.BALANCE.equals(request.purpose()) ? standing.due() : standing.nextDue().amount();
		return new Quote(request.courseId(), course.titleEn(), course.titleBn(), request.purpose(), null,
				amount.setScale(2, RoundingMode.HALF_UP), own.listPrice(), own.discountPercent(), null, own.id());
	}

	/** The course's titles, when it is on sale. A draft is not found; an archived course is not on sale. */
	private Titles courseOnSale(UUID courseId) {
		Titles course = courseOfStudents(courseId);
		if (!"PUBLISHED".equals(course.status())) {
			throw LmsErrors.refuse("notOnSale");
		}
		return course;
	}

	/** The course's titles for a payment on an enrolment: published or archived. A draft or a missing course is not found. */
	private Titles courseOfStudents(UUID courseId) {
		List<Titles> rows = jdbc.query("select status, title_en, title_bn from lms_courses where id = ?",
				(rs, rowNum) -> new Titles(rs.getString("status"), rs.getString("title_en"), rs.getString("title_bn")), courseId);
		if (rows.isEmpty() || "DRAFT".equals(rows.get(0).status())) {
			throw notFound();
		}
		return rows.get(0);
	}

	static ApiException notFound() {
		return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
	}

	private static ApiException validationFailed() {
		return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
	}

	/** The course's status and titles, as the quote needs them. */
	record Titles(String status, String titleEn, String titleBn) {
	}

	/**
	 * What the order charges and what it fixes. {@code parts} is the enrolment's parts for a first purchase (null for a later part);
	 * {@code enrolmentId} is the enrolment a later part pays on (null for a first purchase).
	 */
	record Quote(UUID courseId, String titleEn, String titleBn, String purpose, UUID optionId, BigDecimal amount,
			BigDecimal listPrice, Integer discountPercent, List<LmsStanding.Part> parts, UUID enrolmentId) {
	}

}
