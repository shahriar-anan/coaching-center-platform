package com.coachingcenter.api.lms;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reads enrolments: the live enrolment of a student on a course, its parts, and its paid total (plan section 7). The paid total counts
 * the payments that are not voided, and takes off refunds.
 */
@Service
public class LmsEnrolmentReader {

	/** Used when a course has no live draft to read the grace days from (it always has one, so this is a guard only). */
	private static final int DEFAULT_GRACE_DAYS = 3;

	private final JdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final Clock clock;

	public LmsEnrolmentReader(JdbcTemplate jdbc, LmsDrafts drafts, Clock clock) {
		this.jdbc = jdbc;
		this.drafts = drafts;
		this.clock = clock;
	}

	/** The student's live enrolment on the course (not revoked), if any. Students see only their own enrolment. */
	@Transactional(readOnly = true)
	public Optional<Enrolment> liveOf(UUID studentId, UUID courseId) {
		List<UUID> ids = jdbc.query(
				"select id from lms_enrolments where student_id = ? and course_id = ? and revoked_at is null",
				(rs, rowNum) -> rs.getObject(1, UUID.class), studentId, courseId);
		return ids.isEmpty() ? Optional.empty() : byId(ids.get(0));
	}

	/** An enrolment by id, revoked or not. */
	@Transactional(readOnly = true)
	public Optional<Enrolment> byId(UUID enrolmentId) {
		List<Enrolment> rows = jdbc.query("""
				select id, course_id, student_id, source, plan, option_id, list_price, discount_percent, agreed_total,
				       started_at, access_ends_at, revoked_at
				from lms_enrolments where id = ?
				""", (rs, rowNum) -> new Enrolment(
				rs.getObject("id", UUID.class),
				rs.getObject("course_id", UUID.class),
				rs.getObject("student_id", UUID.class),
				rs.getString("source"),
				rs.getString("plan"),
				rs.getObject("option_id", UUID.class),
				rs.getBigDecimal("list_price"),
				rs.getObject("discount_percent") == null ? null : rs.getInt("discount_percent"),
				rs.getBigDecimal("agreed_total"),
				rs.getTimestamp("started_at").toInstant(),
				instantOrNull(rs.getTimestamp("access_ends_at")),
				instantOrNull(rs.getTimestamp("revoked_at")),
				List.of(), BigDecimal.ZERO), enrolmentId);
		if (rows.isEmpty()) {
			return Optional.empty();
		}
		Enrolment row = rows.get(0);
		return Optional.of(new Enrolment(row.id(), row.courseId(), row.studentId(), row.source(), row.plan(), row.optionId(),
				row.listPrice(), row.discountPercent(), row.agreedTotal(), row.startedAt(), row.accessEndsAt(), row.revokedAt(),
				parts(row.id()), paid(row.id())));
	}

	/** The standing of an enrolment today, with the grace days of its course's live draft. */
	@Transactional(readOnly = true)
	public LmsStanding.Standing standingOf(Enrolment enrolment) {
		int graceDays = drafts.liveOptional(enrolment.courseId()).map(LmsCourseDraft::graceDays).orElse(DEFAULT_GRACE_DAYS);
		return LmsStanding.standing(enrolment.parts(), enrolment.paid(), graceDays, enrolment.accessEndsAt(),
				enrolment.revokedAt() != null, LmsStanding.dhakaToday(clock), clock.instant());
	}

	/** The parts of an enrolment, in order. */
	@Transactional(readOnly = true)
	public List<LmsStanding.Part> parts(UUID enrolmentId) {
		return jdbc.query("select seq, amount, due_on from lms_instalments where enrolment_id = ? order by seq",
				(rs, rowNum) -> new LmsStanding.Part(rs.getInt("seq"), rs.getBigDecimal("amount"),
						rs.getObject("due_on", LocalDate.class)),
				enrolmentId);
	}

	/** The paid total: payments not voided, refunds taken off. */
	@Transactional(readOnly = true)
	public BigDecimal paid(UUID enrolmentId) {
		BigDecimal paid = jdbc.queryForObject("""
				select coalesce(sum(case when refund then -amount else amount end), 0)
				from lms_payments where enrolment_id = ? and voided_at is null
				""", BigDecimal.class, enrolmentId);
		return paid == null ? BigDecimal.ZERO : paid;
	}

	private static Instant instantOrNull(java.sql.Timestamp timestamp) {
		return timestamp == null ? null : timestamp.toInstant();
	}

	/** An enrolment as the rules read it. {@code paid} is the total of the payments not voided, less refunds. */
	public record Enrolment(UUID id, UUID courseId, UUID studentId, String source, String plan, UUID optionId,
			BigDecimal listPrice, Integer discountPercent, BigDecimal agreedTotal, Instant startedAt, Instant accessEndsAt,
			Instant revokedAt, List<LmsStanding.Part> parts, BigDecimal paid) {
	}

}
