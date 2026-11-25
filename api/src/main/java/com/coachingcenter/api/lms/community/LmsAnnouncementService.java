package com.coachingcenter.api.lms.community;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsErrors;
import com.coachingcenter.api.lms.LmsNotices;

/**
 * Course announcements (plan D17): posted by the Master Admin or System Admin in both languages. Each announcement tells every
 * enrolled student once, through {@link LmsNotices#announcement}. Students read them on the course page.
 */
@Service
public class LmsAnnouncementService {

	/** Titles are stored in 300 characters. */
	static final int MAX_TITLE = 300;

	/** Audit: the entity of an announcement and the posting. The row holds the announcement id only. */
	static final String AUDIT_ENTITY = "LMS_ANNOUNCEMENT";

	static final String AUDIT_POSTED = "LMS_ANNOUNCEMENT_POSTED";

	private final JdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final LmsCommunityGuard guard;

	private final LmsNotices notices;

	private final AuditRecorder audit;

	private final Clock clock;

	public LmsAnnouncementService(JdbcTemplate jdbc, LmsDrafts drafts, LmsCommunityGuard guard, LmsNotices notices,
			AuditRecorder audit, Clock clock) {
		this.jdbc = jdbc;
		this.drafts = drafts;
		this.guard = guard;
		this.notices = notices;
		this.audit = audit;
		this.clock = clock;
	}

	/** The announcements of a course, newest first. An Instructor sees their own courses only. */
	@Transactional(readOnly = true)
	public List<Announcement> list(CurrentActor actor, UUID courseId) {
		drafts.liveCourse(courseId);
		if (!guard.canSeeCourse(actor, courseId)) {
			throw LmsCommunityGuard.forbidden();
		}
		return jdbc.query("""
				select id, title_en, title_bn, body_en, body_bn, created_at from lms_announcements
				where course_id = ? order by created_at desc, id desc
				""", (rs, number) -> row(rs), courseId);
	}

	/** Posts an announcement. Both languages of the title and the body are required. */
	@Transactional
	public void post(CurrentActor actor, UUID courseId, Fields fields) {
		drafts.liveCourse(courseId);
		String titleEn = text(fields == null ? null : fields.titleEn());
		String titleBn = text(fields == null ? null : fields.titleBn());
		String bodyEn = text(fields == null ? null : fields.bodyEn());
		String bodyBn = text(fields == null ? null : fields.bodyBn());
		if (titleEn == null || titleBn == null || bodyEn == null || bodyBn == null) {
			throw LmsErrors.refuse("announcementFields");
		}
		if (titleEn.length() > MAX_TITLE || titleBn.length() > MAX_TITLE) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
		}
		UUID id = UUID.randomUUID();
		Timestamp now = Timestamp.from(clock.instant());
		jdbc.update("""
				insert into lms_announcements (id, course_id, title_en, title_bn, body_en, body_bn, created_by, created_at)
				values (?, ?, ?, ?, ?, ?, ?, ?)
				""", id, courseId, titleEn, titleBn, bodyEn, bodyBn, actor.userId(), now);
		audit.record(AUDIT_POSTED, AUDIT_ENTITY, id);
		notices.announcement(id);
	}

	/** Blank text is absent; the value is trimmed. */
	private static String text(String value) {
		return value == null || value.isBlank() ? null : value.trim();
	}

	private static Announcement row(ResultSet rs) throws SQLException {
		return new Announcement(rs.getObject("id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"),
				rs.getString("body_en"), rs.getString("body_bn"), rs.getTimestamp("created_at").toInstant().toString());
	}

	/** The four text fields of an announcement as posted. */
	public record Fields(String titleEn, String titleBn, String bodyEn, String bodyBn) {
	}

	/** An announcement as read (contracts LmsAnnouncement). */
	public record Announcement(UUID id, String titleEn, String titleBn, String bodyEn, String bodyBn, String createdAt) {
	}

}
