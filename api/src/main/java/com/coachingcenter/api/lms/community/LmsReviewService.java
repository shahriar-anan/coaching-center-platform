package com.coachingcenter.api.lms.community;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsErrors;

/**
 * Course reviews (plan D18): an enrolled student (any live enrolment) writes one review of a course, 1 to 5 stars and an optional
 * comment, which stays PENDING until staff approve it. Staff (Master Admin, System Admin) approve, hide, or feature an approved
 * review that has a comment. The public list is read by the public area; this service writes and moderates.
 */
@Service
public class LmsReviewService {

	/** The longest review comment, in characters. */
	static final int MAX_COMMENT = 1000;

	/** Audit: the entity of a review, and the moderation. The row holds the review id only. */
	static final String AUDIT_ENTITY = "LMS_REVIEW";

	static final String AUDIT_MODERATED = "LMS_REVIEW_MODERATED";

	private final JdbcTemplate jdbcTemplate;

	private final NamedParameterJdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final LmsEnrolmentReader enrolments;

	private final AuditRecorder audit;

	private final Clock clock;

	public LmsReviewService(JdbcTemplate jdbcTemplate, LmsDrafts drafts, LmsEnrolmentReader enrolments, AuditRecorder audit,
			Clock clock) {
		this.jdbcTemplate = jdbcTemplate;
		this.jdbc = new NamedParameterJdbcTemplate(jdbcTemplate);
		this.drafts = drafts;
		this.enrolments = enrolments;
		this.audit = audit;
		this.clock = clock;
	}

	/** The student's review of a course: enrolled, once, rated 1 to 5. Refused with a key when the student is not enrolled or has reviewed. */
	@Transactional
	public void review(CurrentActor actor, UUID courseId, Integer rating, String comment) {
		LmsCommunityGuard.requireStudent(actor);
		drafts.liveCourse(courseId);
		if (rating == null || rating < 1 || rating > 5) {
			throw validation();
		}
		String text = comment == null || comment.isBlank() ? null : comment.trim();
		if (text != null && text.codePointCount(0, text.length()) > MAX_COMMENT) {
			throw validation();
		}
		if (enrolments.liveOf(actor.userId(), courseId).isEmpty()) {
			throw LmsErrors.refuse("reviewEnrolled");
		}
		int written = jdbcTemplate.update("""
				insert into lms_reviews (id, course_id, student_id, rating, comment, status, featured, created_at, updated_at)
				values (?, ?, ?, ?, ?, 'PENDING', false, ?, ?)
				on conflict (course_id, student_id) do nothing
				""", UUID.randomUUID(), courseId, actor.userId(), rating.shortValue(), text, Timestamp.from(clock.instant()),
				Timestamp.from(clock.instant()));
		if (written == 0) {
			throw LmsErrors.refuse("reviewTwice");
		}
	}

	/** Every review of a course for staff, newest first, whatever its status. */
	@Transactional(readOnly = true)
	public List<StaffReview> staffList(UUID courseId) {
		drafts.liveCourse(courseId);
		return jdbc.query("""
				select r.id, r.rating, r.comment, r.status, r.featured, r.created_at,
				  coalesce((select sp.full_name from student_profiles sp where sp.user_id = r.student_id), 'Student') as author_name
				from lms_reviews r where r.course_id = :course order by r.created_at desc, r.id desc
				""", new MapSqlParameterSource("course", courseId), (rs, number) -> row(rs));
	}

	/**
	 * Approves, hides, or features a review. A feature needs an approved review with a comment; otherwise the review is not featured.
	 * The status is APPROVED or HIDDEN only, so a review never goes back to PENDING.
	 */
	@Transactional
	public void moderate(CurrentActor actor, UUID reviewId, String status, boolean featured) {
		if (!"APPROVED".equals(status) && !"HIDDEN".equals(status)) {
			throw validation();
		}
		Integer found = jdbcTemplate.queryForObject("select count(*) from lms_reviews where id = ?", Integer.class, reviewId);
		if (found == null || found == 0) {
			throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
		}
		boolean withComment = Boolean.TRUE.equals(jdbcTemplate.queryForObject(
				"select comment is not null and btrim(comment) <> '' from lms_reviews where id = ?", Boolean.class, reviewId));
		boolean feature = "APPROVED".equals(status) && featured && withComment;
		Timestamp now = Timestamp.from(clock.instant());
		jdbcTemplate.update("""
				update lms_reviews set status = ?, featured = ?, moderated_by = ?, moderated_at = ?, updated_at = ? where id = ?
				""", status, feature, actor.userId(), now, now, reviewId);
		audit.record(AUDIT_MODERATED, AUDIT_ENTITY, reviewId);
	}

	private static StaffReview row(ResultSet rs) throws SQLException {
		return new StaffReview(rs.getObject("id", UUID.class), rs.getString("author_name"), rs.getInt("rating"),
				rs.getString("comment"), rs.getTimestamp("created_at").toInstant().toString(), rs.getString("status"),
				rs.getBoolean("featured"));
	}

	private static ApiException validation() {
		return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
	}

	/** A review as staff see it (contracts section 3 LmsReview, with {@code mine} false). */
	public record StaffReview(UUID id, String authorName, int rating, String comment, String createdAt, String status,
			boolean featured) {
	}

}
