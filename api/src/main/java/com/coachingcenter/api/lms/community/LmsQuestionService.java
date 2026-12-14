package com.coachingcenter.api.lms.community;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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
import com.coachingcenter.api.lms.LmsAccess;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsErrors;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemState;
import com.coachingcenter.api.lms.LmsNotices;
import com.coachingcenter.api.lms.LmsStanding;
import com.coachingcenter.api.staffnotifications.StaffNotificationWriter;
import com.coachingcenter.api.staffnotifications.StaffTasks;

/**
 * Q&amp;A under a class (plan D16, contracts section 3, preview store). A student asks while the class is open, reads while it is
 * open or locked for an unpaid part, and deletes an unanswered question of their own. Staff answer (Master Admin, System Admin, or
 * an Instructor linked to the course) and hide or show (Master Admin, System Admin).
 *
 * <p>
 * The daily limit counts every question the student asked that Dhaka day, deleted ones included, so deleting a question does not
 * free a slot. Hidden questions show only to their author.
 */
@Service
public class LmsQuestionService {

	/** The most questions a student may ask in one Dhaka day. */
	static final int DAILY_LIMIT = 10;

	/** The longest question, in characters (the column allows 1000). */
	static final int MAX_LENGTH = 1000;

	/** Audit: the entity of a question, and what staff did to it. The row holds the question id only. */
	static final String AUDIT_ENTITY = "LMS_QUESTION";

	static final String AUDIT_ANSWERED = "LMS_QUESTION_ANSWERED";

	static final String AUDIT_HIDDEN = "LMS_QUESTION_HIDDEN";

	static final String AUDIT_SHOWN = "LMS_QUESTION_SHOWN";

	private static final String QUESTIONS = """
			select q.id, q.course_id, q.item_id, q.student_id, q.body, q.hidden, q.created_at,
			  coalesce((select sp.full_name from student_profiles sp where sp.user_id = q.student_id), 'Student') as author_name
			from lms_questions q
			""";

	private final JdbcTemplate jdbcTemplate;

	private final NamedParameterJdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final LmsAccess access;

	private final LmsCommunityGuard guard;

	private final LmsNotices notices;

	private final StaffNotificationWriter staffNotices;

	private final AuditRecorder audit;

	private final Clock clock;

	public LmsQuestionService(JdbcTemplate jdbcTemplate, LmsDrafts drafts, LmsAccess access, LmsCommunityGuard guard,
			LmsNotices notices, StaffNotificationWriter staffNotices, AuditRecorder audit, Clock clock) {
		this.jdbcTemplate = jdbcTemplate;
		this.jdbc = new NamedParameterJdbcTemplate(jdbcTemplate);
		this.drafts = drafts;
		this.access = access;
		this.guard = guard;
		this.notices = notices;
		this.staffNotices = staffNotices;
		this.audit = audit;
		this.clock = clock;
	}

	/** The questions on an item the student may read (open or locked), with how many they may still ask today. */
	@Transactional(readOnly = true)
	public QuestionList list(CurrentActor actor, UUID itemId) {
		LmsCommunityGuard.requireStudent(actor);
		LmsDrafts.LiveItem found = liveItem(itemId);
		if (!readable(actor, found)) {
			throw new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "courses.errors.locked");
		}
		List<Row> rows = jdbc.query(QUESTIONS + """
				where q.item_id = :item and q.deleted_at is null and (q.hidden = false or q.student_id = :me)
				order by q.created_at desc, q.id desc
				""", new MapSqlParameterSource("item", itemId).addValue("me", actor.userId()), (rs, number) -> row(rs));
		List<Question> questions = new ArrayList<>();
		Map<UUID, List<Answer>> answers = answersOf(rows);
		for (Row row : rows) {
			questions.add(new Question(row.id(), row.itemId(), row.authorName(), row.body(), row.createdAt().toString(),
					row.studentId().equals(actor.userId()), row.hidden(), answers.getOrDefault(row.id(), List.of())));
		}
		return new QuestionList(questions, Math.max(0, DAILY_LIMIT - askedToday(actor.userId())));
	}

	/** Asks a question on an open class. Refused for a locked class, an empty or long text, or the daily limit. */
	@Transactional
	public void ask(CurrentActor actor, UUID itemId, String text) {
		LmsCommunityGuard.requireStudent(actor);
		LmsDrafts.LiveItem found = liveItem(itemId);
		if (access.stateFor(found.courseId(), found.item(), actor.userId()) != LmsItemState.OPEN
				|| access.lockedOut(found.courseId(), actor.userId())) {
			throw LmsErrors.refuse("askLocked");
		}
		String body = text == null ? "" : text.trim();
		if (body.isEmpty()) {
			throw LmsErrors.refuse("questionEmpty");
		}
		if (body.codePointCount(0, body.length()) > MAX_LENGTH) {
			throw LmsErrors.refuse("questionLong");
		}
		if (askedToday(actor.userId()) >= DAILY_LIMIT) {
			throw LmsErrors.refuse("questionLimit");
		}
		UUID id = UUID.randomUUID();
		jdbcTemplate.update("insert into lms_questions (id, course_id, item_id, student_id, body, created_at) values (?, ?, ?, ?, ?, ?)",
				id, found.courseId(), itemId, actor.userId(), body, Timestamp.from(clock.instant()));
		notices.questionAsked(id);
	}

	/** Deletes the student's own question while nobody has answered it. */
	@Transactional
	public void delete(CurrentActor actor, UUID questionId) {
		LmsCommunityGuard.requireStudent(actor);
		Integer own = jdbcTemplate.queryForObject(
				"select count(*) from lms_questions where id = ? and student_id = ? and deleted_at is null", Integer.class, questionId,
				actor.userId());
		if (own == null || own == 0) {
			throw notFound();
		}
		Integer answers = jdbcTemplate.queryForObject("select count(*) from lms_answers where question_id = ?", Integer.class, questionId);
		if (answers != null && answers > 0) {
			throw LmsErrors.refuse("questionAnswered");
		}
		jdbcTemplate.update("update lms_questions set deleted_at = ? where id = ?", Timestamp.from(clock.instant()), questionId);
		staffNotices.complete(StaffTasks.courseQuestion(questionId));
	}

	/** Every question of a course for staff, unanswered first, then newest first. An Instructor sees only their own courses. */
	@Transactional(readOnly = true)
	public List<StaffQuestion> staffList(CurrentActor actor, UUID courseId) {
		drafts.liveCourse(courseId);
		if (!guard.canSeeCourse(actor, courseId)) {
			throw LmsCommunityGuard.forbidden();
		}
		List<Row> rows = jdbc.query(QUESTIONS + """
				where q.course_id = :course and q.deleted_at is null
				order by exists (select 1 from lms_answers a where a.question_id = q.id), q.created_at desc, q.id desc
				""", new MapSqlParameterSource("course", courseId), (rs, number) -> row(rs));
		Map<UUID, LmsItemDraft> items = new HashMap<>();
		for (LmsItemDraft item : drafts.liveItems(courseId)) {
			items.put(item.id(), item);
		}
		Map<UUID, List<Answer>> answers = answersOf(rows);
		List<StaffQuestion> questions = new ArrayList<>();
		for (Row row : rows) {
			LmsItemDraft item = items.get(row.itemId());
			questions.add(new StaffQuestion(row.id(), row.itemId(), row.authorName(), row.body(), row.createdAt().toString(), false,
					row.hidden(), answers.getOrDefault(row.id(), List.of()), item == null ? "" : item.titleEn(),
					item == null ? "" : item.titleBn()));
		}
		return questions;
	}

	/** A staff answer. The Instructor must be linked to the question's course. Notifies the student who asked. */
	@Transactional
	public void answer(CurrentActor actor, UUID questionId, String text) {
		Row question = staffQuestion(questionId);
		if (!guard.canSeeCourse(actor, question.courseId())) {
			throw LmsCommunityGuard.forbidden();
		}
		String body = text == null ? "" : text.trim();
		if (body.isEmpty()) {
			throw LmsErrors.refuse("questionEmpty");
		}
		jdbcTemplate.update(
				"insert into lms_answers (id, question_id, author_id, author_role, body, created_at) values (?, ?, ?, ?, ?, ?)",
				UUID.randomUUID(), questionId, actor.userId(), actor.role().name(), body, Timestamp.from(clock.instant()));
		audit.record(AUDIT_ANSWERED, AUDIT_ENTITY, questionId);
		staffNotices.complete(StaffTasks.courseQuestion(questionId));
		notices.questionAnswered(questionId);
	}

	/** Hides a question from everyone but its author, or shows it again. */
	@Transactional
	public void setHidden(CurrentActor actor, UUID questionId, boolean hidden) {
		staffQuestion(questionId);
		Timestamp now = hidden ? Timestamp.from(clock.instant()) : null;
		jdbcTemplate.update("update lms_questions set hidden = ?, hidden_by = ?, hidden_at = ? where id = ?", hidden,
				hidden ? actor.userId() : null, now, questionId);
		audit.record(hidden ? AUDIT_HIDDEN : AUDIT_SHOWN, AUDIT_ENTITY, questionId);
		if (hidden) {
			staffNotices.complete(StaffTasks.courseQuestion(questionId));
		}
	}

	/** The item's live copy, or 404 when it is not in a course's live draft or was never indexed. */
	private LmsDrafts.LiveItem liveItem(UUID itemId) {
		LmsDrafts.LiveItem found = drafts.findLiveItem(itemId).orElseThrow(LmsQuestionService::notFound);
		Integer indexed = jdbcTemplate.queryForObject("select count(*) from lms_items where id = ?", Integer.class, itemId);
		if (indexed == null || indexed == 0) {
			throw notFound();
		}
		return found;
	}

	/** Open, or locked for an unpaid part (OVERDUE): the states that may read Q&amp;A. */
	private boolean readable(CurrentActor actor, LmsDrafts.LiveItem found) {
		LmsItemState state = access.stateFor(found.courseId(), found.item(), actor.userId());
		return state == LmsItemState.OPEN || state == LmsItemState.OVERDUE;
	}

	/** Questions the student asked today (Dhaka), deleted ones included. */
	private int askedToday(UUID studentId) {
		LocalDate today = LmsStanding.dhakaToday(clock);
		Instant start = today.atStartOfDay(LmsStanding.DHAKA).toInstant();
		Integer count = jdbcTemplate.queryForObject(
				"select count(*) from lms_questions where student_id = ? and created_at >= ? and created_at < ?", Integer.class,
				studentId, Timestamp.from(start), Timestamp.from(LmsStanding.endOfDhakaDay(today)));
		return count == null ? 0 : count;
	}

	/** A question that is not deleted, or 404. */
	private Row staffQuestion(UUID questionId) {
		List<Row> rows = jdbc.query(QUESTIONS + " where q.id = :id and q.deleted_at is null",
				new MapSqlParameterSource("id", questionId), (rs, number) -> row(rs));
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	private Map<UUID, List<Answer>> answersOf(List<Row> questions) {
		Map<UUID, List<Answer>> byQuestion = new HashMap<>();
		if (questions.isEmpty()) {
			return byQuestion;
		}
		List<UUID> ids = questions.stream().map(Row::id).toList();
		jdbc.query("""
				select a.id, a.question_id, a.author_role, a.body, a.created_at,
				  coalesce((select ap.full_name from admin_profiles ap where ap.user_id = a.author_id),
				    (select li.name_en from lms_instructors li where li.user_id = a.author_id limit 1), 'Centre team') as author_name
				from lms_answers a where a.question_id in (:ids) order by a.created_at, a.id
				""", new MapSqlParameterSource("ids", ids), (rs) -> {
			byQuestion.computeIfAbsent(rs.getObject("question_id", UUID.class), key -> new ArrayList<>()).add(new Answer(
					rs.getObject("id", UUID.class), rs.getString("author_name"), rs.getString("author_role"), rs.getString("body"),
					rs.getTimestamp("created_at").toInstant().toString()));
		});
		return byQuestion;
	}

	private static Row row(ResultSet rs) throws SQLException {
		return new Row(rs.getObject("id", UUID.class), rs.getObject("course_id", UUID.class), rs.getObject("item_id", UUID.class),
				rs.getObject("student_id", UUID.class), rs.getString("body"), rs.getBoolean("hidden"),
				rs.getTimestamp("created_at").toInstant(), rs.getString("author_name"));
	}

	private static ApiException notFound() {
		return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
	}

	/** One question as stored, with its author's display name. */
	private record Row(UUID id, UUID courseId, UUID itemId, UUID studentId, String body, boolean hidden, Instant createdAt,
			String authorName) {
	}

	/** One answer on a question. {@code authorRole} is MASTER_ADMIN, SYSTEM_ADMIN or INSTRUCTOR. */
	public record Answer(UUID id, String authorName, String authorRole, String body, String createdAt) {
	}

	/** A question as a student sees it. {@code mine} is true for the signed-in student's own question. */
	public record Question(UUID id, UUID itemId, String authorName, String body, String createdAt, boolean mine, boolean hidden,
			List<Answer> answers) {
	}

	/** A question as staff see it, with the title of its item. */
	public record StaffQuestion(UUID id, UUID itemId, String authorName, String body, String createdAt, boolean mine, boolean hidden,
			List<Answer> answers, String itemTitleEn, String itemTitleBn) {
	}

	/** The student's list for an item, and how many questions they may still ask today. */
	public record QuestionList(List<Question> questions, int remainingToday) {
	}

}
