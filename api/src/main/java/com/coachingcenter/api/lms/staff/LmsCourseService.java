package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffSupport.actorId;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.actorRole;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.denied;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.name;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.notFound;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.lms.LmsAccessKind;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsErrors;
import com.coachingcenter.api.lms.LmsExamGrants;
import com.coachingcenter.api.lms.LmsNotices;
import com.coachingcenter.api.lms.LmsStanding;
import com.coachingcenter.api.lms.staff.LmsChangeList.Change;
import com.coachingcenter.api.staffnotifications.StaffNotificationWriter;
import com.coachingcenter.api.staffnotifications.StaffTasks;

import tools.jackson.databind.ObjectMapper;

/**
 * Staff authoring of a course (contracts section 3; plan section 9): create, the draft, staged edits, publish, archive, restore and
 * delete. A DRAFT course's saves go to the live draft. A published or archived course's saves go to the staged revision, which the
 * Master Admin publishes or discards. Every write is audited.
 */
@Service
public class LmsCourseService {

	private static final String LIST_SQL = """
			select c.id, c.title_en, c.title_bn, c.status, c.category_id, c.price, c.updated_at, c.staged_draft is not null as waiting,
			       (select count(*) from lms_enrolments e where e.course_id = c.id and e.revoked_at is null) as enrolled,
			       (select coalesce(sum(case when p.refund then -p.amount else p.amount end), 0)
			        from lms_payments p join lms_enrolments e on e.id = p.enrolment_id
			        where e.course_id = c.id and p.voided_at is null) as income
			from lms_courses c
			""";

	/** The course's own instructors: an Instructor sees only the courses whose live draft names their profile. */
	private static final String OWN_COURSE = """
			exists (select 1 from jsonb_array_elements_text(c.live_draft -> 'instructorIds') as ids(id)
			        join lms_instructors i on i.id = ids.id::uuid
			        where i.user_id = ?)
			""";

	private final JdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final LmsDraftChecks checks;

	private final LmsChangeList changes;

	private final LmsItemIndex index;

	private final LmsNotices notices;

	private final StaffNotificationWriter staffNotices;

	private final LmsExamGrants examGrants;

	private final AuditRecorder audit;

	private final ObjectMapper json;

	private final Clock clock;

	public LmsCourseService(JdbcTemplate jdbc, LmsDrafts drafts, LmsDraftChecks checks, LmsChangeList changes, LmsItemIndex index,
			LmsNotices notices, LmsExamGrants examGrants, StaffNotificationWriter staffNotices, AuditRecorder audit, ObjectMapper json,
			Clock clock) {
		this.jdbc = jdbc;
		this.drafts = drafts;
		this.checks = checks;
		this.changes = changes;
		this.index = index;
		this.notices = notices;
		this.staffNotices = staffNotices;
		this.examGrants = examGrants;
		this.audit = audit;
		this.json = json;
		this.clock = clock;
	}

	/** The course rows of the staff list. An Instructor gets only their own courses. */
	@Transactional(readOnly = true)
	public List<CourseRow> list() {
		boolean instructor = actorRole() == Role.INSTRUCTOR;
		String sql = LIST_SQL + (instructor ? " where " + OWN_COURSE : "") + " order by c.created_at desc";
		Object[] args = instructor ? new Object[] { actorId() } : new Object[0];
		Map<UUID, List<UUID>> instructorUsers = instructorUsers();
		return jdbc.query(sql, (rs, rowNum) -> {
			UUID id = rs.getObject("id", UUID.class);
			return new CourseRow(id, rs.getString("title_en"), rs.getString("title_bn"), rs.getString("status"),
					rs.getObject("category_id", UUID.class), rs.getBigDecimal("price"), rs.getInt("enrolled"),
					rs.getBigDecimal("income"), rs.getBoolean("waiting"), instant(rs.getTimestamp("updated_at")),
					instructorUsers.getOrDefault(id, List.of()));
		}, args);
	}

	/** Creates a draft course with the preview's defaults. Returns its id. */
	@Transactional
	public CreatedCourse create(CreateCourse input) {
		String titleEn = name(input == null ? null : input.titleEn(), "titleEn");
		String titleBn = name(input == null ? null : input.titleBn(), "titleBn");
		if (titleEn == null || titleBn == null) {
			throw LmsErrors.refuse("titleRequired");
		}
		UUID categoryId = input.categoryId();
		if (categoryId != null) {
			checks.requireCategory(categoryId);
		}
		LocalDate today = LmsStanding.dhakaToday(clock);
		LmsCourseDraft draft = new LmsCourseDraft(titleEn, titleBn, "", "", "", "", categoryId, null, BigDecimal.ZERO, null, null,
				false, 3, new LmsAccessRule(LmsAccessKind.FIXED_DATE, LmsStanding.addDays(today, 180), null), null, List.of(),
				List.of(), null, List.of(), null, null, null);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into lms_courses (id, status, live_draft, title_en, title_bn, category_id, price, popular, created_by)
				values (?, 'DRAFT', cast(? as jsonb), ?, ?, ?, ?, false, ?)
				""", id, json.writeValueAsString(draft), titleEn, titleBn, categoryId, BigDecimal.ZERO, actorId());
		audit.record(LmsStaffAudit.COURSE_CREATED, LmsStaffAudit.COURSE, id);
		return new CreatedCourse(id);
	}

	/** One course as the staff course page reads it, with the staged revision and its change list. */
	@Transactional(readOnly = true)
	public StaffCourseView read(UUID id) {
		if (actorRole() == Role.INSTRUCTOR && !ownCourse(id)) {
			throw denied();
		}
		return view(id);
	}

	/** Saves the draft: the live draft of a DRAFT course, otherwise the staged revision (cleared when it equals the live version). */
	@Transactional
	public StaffCourseView saveDraft(UUID id, LmsCourseDraft body) {
		Head head = head(id, true);
		boolean draft = "DRAFT".equals(head.status());
		LmsCourseDraft checked = checks.check(body, !draft);
		if (draft) {
			drafts.writeLive(id, checked);
			syncColumns(id, checked);
			audit.record(LmsStaffAudit.COURSE_DRAFT_SAVED, LmsStaffAudit.COURSE, id);
			return view(id);
		}
		// Both sides go through the same checks, so a stored draft with other number scales still compares equal.
		LmsCourseDraft live = checks.check(drafts.liveCourse(id), false, false);
		if (json.writeValueAsString(checked).equals(json.writeValueAsString(live))) {
			clearStaged(id);
			audit.record(LmsStaffAudit.COURSE_STAGE_DISCARDED, LmsStaffAudit.COURSE, id);
			return view(id);
		}
		drafts.writeStaged(id, checked);
		jdbc.update("update lms_courses set staged_by = ?, staged_at = now(), updated_at = now() where id = ?", actorId(), id);
		audit.record(LmsStaffAudit.COURSE_STAGED, LmsStaffAudit.COURSE, id);
		if (actorRole() == Role.SYSTEM_ADMIN && !head.waiting()) {
			notices.courseChangesWaiting(id);
		}
		return view(id);
	}

	/** Drops the staged revision of a course. */
	@Transactional
	public StaffCourseView discard(UUID id) {
		head(id, true);
		clearStaged(id);
		audit.record(LmsStaffAudit.COURSE_STAGE_DISCARDED, LmsStaffAudit.COURSE, id);
		return view(id);
	}

	/**
	 * Publishes a DRAFT course (its live draft must have at least one item), or the staged revision of a published one. A publish of a
	 * revision keeps a change log row. Either way the item index is rewritten.
	 */
	@Transactional
	public StaffCourseView publish(UUID id) {
		Head head = head(id, true);
		if ("DRAFT".equals(head.status())) {
			LmsCourseDraft live = checks.check(drafts.liveCourse(id), true);
			if (live.sections().stream().allMatch(section -> section.items().isEmpty())) {
				throw LmsErrors.refuse("publishEmpty");
			}
			drafts.writeLive(id, live);
			syncColumns(id, live);
			jdbc.update("""
					update lms_courses set status = 'PUBLISHED', published_at = now(), published_by = ?, updated_at = now()
					where id = ?
					""", actorId(), id);
			index.rewrite(id, live);
			audit.record(LmsStaffAudit.COURSE_PUBLISHED, LmsStaffAudit.COURSE, id);
			return view(id);
		}
		if (!head.waiting()) {
			throw LmsErrors.refuse("nothingToPublish");
		}
		LmsCourseDraft staged = checks.check(drafts.staged(id).orElseThrow(LmsStaffSupport::notFound), true);
		List<Change> changed = changes.between(drafts.liveCourse(id), staged);
		jdbc.update("""
				insert into lms_change_log (id, course_id, changes, published_by, published_at)
				values (?, ?, cast(? as jsonb), ?, now())
				""", UUID.randomUUID(), id, json.writeValueAsString(changed), actorId());
		drafts.writeLive(id, staged);
		syncColumns(id, staged);
		clearStaged(id);
		index.rewrite(id, staged);
		// The enrolled students get the exams the change added (plan section 6, rule 5).
		for (UUID enrolmentId : jdbc.queryForList("select id from lms_enrolments where course_id = ? and revoked_at is null", UUID.class,
				id)) {
			examGrants.sync(enrolmentId);
		}
		audit.record(LmsStaffAudit.COURSE_CHANGES_PUBLISHED, LmsStaffAudit.COURSE, id);
		return view(id);
	}

	/** Takes a published course off the catalogue. Its enrolled students keep their access. */
	@Transactional
	public StaffCourseView archive(UUID id) {
		Head head = head(id, true);
		if (!"PUBLISHED".equals(head.status())) {
			throw LmsErrors.refuse("archivePublished");
		}
		jdbc.update("update lms_courses set status = 'ARCHIVED', updated_at = now() where id = ?", id);
		audit.record(LmsStaffAudit.COURSE_ARCHIVED, LmsStaffAudit.COURSE, id);
		return view(id);
	}

	/** Puts an archived course back in the catalogue. */
	@Transactional
	public StaffCourseView restore(UUID id) {
		Head head = head(id, true);
		if ("ARCHIVED".equals(head.status())) {
			jdbc.update("update lms_courses set status = 'PUBLISHED', updated_at = now() where id = ?", id);
			audit.record(LmsStaffAudit.COURSE_RESTORED, LmsStaffAudit.COURSE, id);
		}
		return view(id);
	}

	/** Deletes a draft course that has no enrolments. */
	@Transactional
	public void delete(UUID id) {
		Head head = head(id, true);
		if (!("DRAFT".equals(head.status()) && enrolmentCount(id, false) == 0)) {
			throw LmsErrors.refuse("notDeletable");
		}
		jdbc.update("delete from lms_favourites where course_id = ?", id);
		jdbc.update("delete from lms_announcements where course_id = ?", id);
		jdbc.update("delete from lms_change_log where course_id = ?", id);
		jdbc.update("delete from lms_items where course_id = ?", id);
		jdbc.update("delete from lms_courses where id = ?", id);
		audit.record(LmsStaffAudit.COURSE_DELETED, LmsStaffAudit.COURSE, id);
	}

	private StaffCourseView view(UUID id) {
		Head head = head(id, false);
		LmsCourseDraft live = drafts.liveCourse(id);
		Optional<LmsCourseDraft> staged = drafts.staged(id);
		List<Change> pending = staged.isPresent() ? changes.between(live, staged.get()) : List.of();
		return new StaffCourseView(id, head.status(), head.publishedAt(), live, staged.orElse(null), stagedByName(head.stagedBy()),
				head.stagedAt(), pending, enrolmentCount(id, false), "DRAFT".equals(head.status()) && enrolmentCount(id, true) == 0);
	}

	private int enrolmentCount(UUID courseId, boolean includingRevoked) {
		String sql = includingRevoked
				? "select count(*) from lms_enrolments where course_id = ?"
				: "select count(*) from lms_enrolments where course_id = ? and revoked_at is null";
		Integer count = jdbc.queryForObject(sql, Integer.class, courseId);
		return count == null ? 0 : count;
	}

	private void clearStaged(UUID id) {
		drafts.clearStaged(id);
		jdbc.update("update lms_courses set staged_by = null, staged_at = null where id = ?", id);
		staffNotices.complete(StaffTasks.courseChanges(id));
	}

	/** The title, category, price and popular columns the lists read, copied from the live draft on every live write. */
	private void syncColumns(UUID id, LmsCourseDraft live) {
		jdbc.update("""
				update lms_courses
				set title_en = ?, title_bn = ?, category_id = ?, price = ?, popular = ?, updated_at = now(), version = version + 1
				where id = ?
				""", live.titleEn(), live.titleBn(), live.categoryId(), live.price(), live.popular(), id);
	}

	private Head head(UUID id, boolean lock) {
		String sql = "select status, published_at, staged_by, staged_at, staged_draft is not null as waiting from lms_courses where id = ?"
				+ (lock ? " for update" : "");
		List<Head> rows = jdbc.query(sql, (rs, rowNum) -> new Head(rs.getString("status"), instant(rs.getTimestamp("published_at")),
				rs.getObject("staged_by", UUID.class), instant(rs.getTimestamp("staged_at")), rs.getBoolean("waiting")), id);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	private boolean ownCourse(UUID courseId) {
		Boolean own = jdbc.queryForObject("select exists (select 1 from lms_courses c where c.id = ? and " + OWN_COURSE + ")",
				Boolean.class, courseId, actorId());
		return Boolean.TRUE.equals(own);
	}

	private String stagedByName(UUID userId) {
		if (userId == null) {
			return null;
		}
		List<String> names = jdbc.queryForList("""
				select coalesce(ap.full_name, u.email) from users u
				left join admin_profiles ap on ap.user_id = u.id
				where u.id = ?
				""", String.class, userId);
		return names.isEmpty() ? null : names.get(0);
	}

	/** Each course's instructors' account ids, from its live draft. */
	private Map<UUID, List<UUID>> instructorUsers() {
		Map<UUID, List<UUID>> out = new HashMap<>();
		jdbc.query("""
				select c.id, i.user_id
				from lms_courses c, jsonb_array_elements_text(c.live_draft -> 'instructorIds') as ids(id)
				join lms_instructors i on i.id = ids.id::uuid
				where i.user_id is not null
				""", rs -> {
			out.computeIfAbsent(rs.getObject("id", UUID.class), key -> new ArrayList<>()).add(rs.getObject("user_id", UUID.class));
		});
		return out;
	}

	private static Instant instant(java.sql.Timestamp timestamp) {
		return timestamp == null ? null : timestamp.toInstant();
	}

	/** A course's row as the staff list reads it (types.ts {@code LmsStaffCourseRow}). */
	public record CourseRow(UUID id, String titleEn, String titleBn, String status, UUID categoryId, BigDecimal price, int enrolled,
			BigDecimal income, boolean changesWaiting, Instant updatedAt, List<UUID> instructorUserIds) {
	}

	/** A course as the staff course page reads it (types.ts {@code LmsStaffCourse}). */
	public record StaffCourseView(UUID id, String status, Instant publishedAt, LmsCourseDraft live, LmsCourseDraft staged,
			String stagedBy, Instant stagedAt, List<Change> changes, int enrolled, boolean deletable) {
	}

	/** The body of create (types.ts {@code LmsCreateCourse}). */
	public record CreateCourse(String titleEn, String titleBn, UUID categoryId) {
	}

	public record CreatedCourse(UUID id) {
	}

	private record Head(String status, Instant publishedAt, UUID stagedBy, Instant stagedAt, boolean waiting) {
	}

}
