package com.coachingcenter.api.lms.learn;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.lms.LmsCategoryTree;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsEnrolmentReader.Enrolment;
import com.coachingcenter.api.lms.LmsEnrolmentStatus;
import com.coachingcenter.api.lms.LmsErrors;
import com.coachingcenter.api.lms.LmsExamGrants;
import com.coachingcenter.api.lms.LmsNotices;
import com.coachingcenter.api.lms.LmsStanding;

/**
 * The public catalogue and the course page, and the free enrolment and favourites of a student (plan sections 6 and 10). Routes in
 * contracts section 3, "Public and student". Every rule that is not a read is here; the reads are in {@link LearnCourseReader}.
 */
@Service
public class LearnCatalogueService {

	private final JdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final LearnCourseReader reader;

	private final LmsExamGrants examGrants;

	private final LmsNotices notices;

	private final LmsCategoryTree tree;

	public LearnCatalogueService(JdbcTemplate jdbc, LmsDrafts drafts, LearnCourseReader reader, LmsExamGrants examGrants,
			LmsNotices notices, LmsCategoryTree tree) {
		this.jdbc = jdbc;
		this.drafts = drafts;
		this.reader = reader;
		this.examGrants = examGrants;
		this.notices = notices;
		this.tree = tree;
	}

	/**
	 * Every live category, in position order (V113): an empty one stays, so the door can say "Coming soon". Each has the published
	 * courses in it ({@code courseCount}) and in it and every subcategory ({@code branchCourseCount}).
	 */
	@Transactional(readOnly = true)
	public List<LearnViews.Category> categories() {
		Map<UUID, Long> own = new HashMap<>();
		jdbc.query("select category_id, count(*) as n from lms_courses where status = 'PUBLISHED' and category_id is not null "
				+ "group by category_id", (org.springframework.jdbc.core.RowCallbackHandler) rs -> own.put(
						rs.getObject("category_id", UUID.class), rs.getLong("n")));
		List<CategoryRow> rows = jdbc.query("select id, title_en, title_bn, position, parent_id from lms_categories "
				+ "where deleted_at is null order by position, title_en", (rs, rowNum) -> new CategoryRow(rs.getObject("id", UUID.class),
						rs.getString("title_en"), rs.getString("title_bn"), rs.getInt("position"),
						rs.getObject("parent_id", UUID.class)));
		Map<UUID, List<UUID>> children = new HashMap<>();
		for (CategoryRow row : rows) {
			if (row.parentId() != null) {
				children.computeIfAbsent(row.parentId(), key -> new ArrayList<>()).add(row.id());
			}
		}
		List<LearnViews.Category> out = new ArrayList<>();
		for (CategoryRow row : rows) {
			long branch = 0;
			for (UUID member : branchOf(row.id(), children)) {
				branch += own.getOrDefault(member, 0L);
			}
			out.add(new LearnViews.Category(row.id(), row.titleEn(), row.titleBn(), row.position(), own.getOrDefault(row.id(), 0L),
					row.parentId(), branch));
		}
		return out;
	}

	/** The category and every category under it, from the children map read once for the whole list. */
	private static Set<UUID> branchOf(UUID id, Map<UUID, List<UUID>> children) {
		Set<UUID> found = new LinkedHashSet<>();
		Deque<UUID> pending = new ArrayDeque<>();
		pending.add(id);
		while (!pending.isEmpty()) {
			UUID current = pending.poll();
			if (found.add(current)) {
				pending.addAll(children.getOrDefault(current, List.of()));
			}
		}
		return found;
	}

	private record CategoryRow(UUID id, String titleEn, String titleBn, int position, UUID parentId) {
	}

	/**
	 * Published courses, filtered by category and by a text search over the titles and summaries (both languages). With
	 * {@code branch}, the category's subcategories count too (D4).
	 */
	@Transactional(readOnly = true)
	public List<LearnViews.Card> courses(String category, String query, boolean branch) {
		Optional<UUID> student = LearnViewer.studentId();
		String needle = query == null ? "" : query.toLowerCase().trim();
		Set<UUID> wanted = wantedCategories(category, branch);
		List<LearnViews.Card> out = new ArrayList<>();
		for (UUID id : jdbc.queryForList("select id from lms_courses where status = 'PUBLISHED' order by created_at", UUID.class)) {
			LmsCourseDraft draft = drafts.liveCourse(id);
			if (wanted != null && (draft.categoryId() == null || !wanted.contains(draft.categoryId()))) {
				continue;
			}
			if (!needle.isEmpty() && !searchText(draft).contains(needle)) {
				continue;
			}
			out.add(reader.card(id, draft, student, reader.isEnrolled(student, id)));
		}
		return out;
	}

	/** The categories a course filter accepts: none when there is no filter (null); an unknown id matches nothing. */
	private Set<UUID> wantedCategories(String category, boolean branch) {
		if (category == null || category.isBlank()) {
			return null;
		}
		UUID id;
		try {
			id = UUID.fromString(category.trim());
		}
		catch (IllegalArgumentException e) {
			return Set.of();
		}
		return branch ? tree.branch(id) : Set.of(id);
	}

	private static String searchText(LmsCourseDraft draft) {
		return (draft.titleEn() + " " + draft.titleBn() + " " + draft.summaryEn() + " " + draft.summaryBn()).toLowerCase();
	}

	/** The course page. Draft is hidden; archived is shown only to an enrolled student (contracts section 3). */
	@Transactional(readOnly = true)
	public LearnViews.Detail detail(UUID courseId) {
		Optional<UUID> student = LearnViewer.studentId();
		LmsCourseDraft draft = reader.readableDraft(courseId, student);
		Optional<Enrolment> enrolment = reader.liveEnrolment(student, courseId);
		boolean enrolled = enrolment.isPresent();
		LmsStanding.Standing standing = enrolment.map(reader::standing).orElse(null);
		Map<UUID, LearnCourseReader.ItemProgress> progress = student.isPresent()
				? reader.progressOf(student.get(), courseId)
				: Map.of();
		List<LearnViews.Instructor> instructors = new ArrayList<>();
		for (UUID instructorId : draft.instructorIds()) {
			reader.instructor(instructorId).ifPresent(instructors::add);
		}
		LearnViews.RoutinePdf routinePdf = draft.routinePdf() == null ? null
				: new LearnViews.RoutinePdf(draft.routinePdf().name(), draft.routinePdf().byteSize());
		boolean canReview = enrolled && !reviewedBy(student.orElse(null), courseId);
		return new LearnViews.Detail(reader.card(courseId, draft, student, enrolled), draft.descriptionEn(), draft.descriptionBn(),
				instructors, reader.sections(draft, standing, student.isPresent(), progress), reader.routine(draft), routinePdf,
				reader.options(draft), draft.access(), draft.graceDays(), enrolled ? draft.whatsappUrl() : null,
				enrolled ? reader.announcements(courseId) : List.of(),
				enrolment.map(e -> reader.enrolmentView(e, draft, standing, progress)).orElse(null),
				student.isPresent(), canReview);
	}

	/** Approved reviews, and the viewer's own whatever their state, featured first then newest (contracts section 3). */
	@Transactional(readOnly = true)
	public List<LearnViews.Review> reviews(UUID courseId) {
		Optional<UUID> student = LearnViewer.studentId();
		reader.readableDraft(courseId, student);
		UUID viewer = student.orElse(null);
		List<LearnViews.Review> out = new ArrayList<>();
		jdbc.query("""
				select r.id, r.student_id, r.rating, r.comment, r.status, r.featured, r.created_at, sp.full_name
				from lms_reviews r
				left join student_profiles sp on sp.user_id = r.student_id
				where r.course_id = ? and (r.status = 'APPROVED' or r.student_id = ?)
				order by r.featured desc, r.created_at desc
				""", (org.springframework.jdbc.core.RowCallbackHandler) rs -> {
					String name = rs.getString("full_name");
					UUID author = rs.getObject("student_id", UUID.class);
					out.add(new LearnViews.Review(rs.getObject("id", UUID.class), name == null || name.isBlank() ? "Student" : name.trim(),
							rs.getInt("rating"), rs.getString("comment"), rs.getTimestamp("created_at").toInstant(),
							rs.getString("status"), author.equals(viewer), rs.getBoolean("featured")));
				}, courseId, viewer);
		return out;
	}

	private boolean reviewedBy(UUID studentId, UUID courseId) {
		if (studentId == null) {
			return false;
		}
		Long count = jdbc.queryForObject("select count(*) from lms_reviews where course_id = ? and student_id = ?", Long.class,
				courseId, studentId);
		return count != null && count > 0;
	}

	/**
	 * A free course: the student enrols at once, with the course's access end (plan section 6). A paid course refuses it. Enrolling
	 * again is a no-op.
	 */
	@Transactional
	public void enrol(UUID courseId) {
		UUID student = LearnViewer.requireStudent();
		LmsCourseDraft draft = reader.publishedDraft(courseId);
		if (draft.price().signum() > 0) {
			throw LmsErrors.refuse("notFree");
		}
		jdbc.queryForObject("select pg_advisory_xact_lock(hashtextextended(?, 0))::text", String.class, student + ":" + courseId);
		Instant now = reader.now();
		Optional<Enrolment> live = reader.liveEnrolment(Optional.of(student), courseId);
		if (live.isPresent()) {
			if (reader.standing(live.get()).status() != LmsEnrolmentStatus.ENDED) {
				return;
			}
			// Its access has ended: it makes way for a new one (one live enrolment per student and course).
			jdbc.update("update lms_enrolments set revoked_at = ?, revoke_reason = ?, updated_at = now() where id = ?",
					Timestamp.from(now), "Replaced by a new enrolment", live.get().id());
		}
		LocalDate end = LmsStanding.accessEndDay(draft.access(), reader.today());
		Timestamp accessEnds = end == null ? null : Timestamp.from(LmsStanding.endOfDhakaDay(end));
		UUID enrolmentId = UUID.randomUUID();
		jdbc.update("""
				insert into lms_enrolments (id, course_id, student_id, source, plan, list_price, agreed_total, started_at,
				  access_ends_at, created_by)
				values (?, ?, ?, 'ORDER', 'FREE', 0, 0, ?, ?, ?)
				""", enrolmentId, courseId, student, Timestamp.from(now), accessEnds, student);
		examGrants.grantForEnrolment(enrolmentId);
		notices.enrolled(enrolmentId);
	}

	/** Marks a published course as a favourite (idempotent). */
	@Transactional
	public void favourite(UUID courseId) {
		UUID student = LearnViewer.requireStudent();
		reader.publishedDraft(courseId);
		jdbc.update("insert into lms_favourites (student_id, course_id) values (?, ?) on conflict do nothing", student, courseId);
	}

	@Transactional
	public void unfavourite(UUID courseId) {
		UUID student = LearnViewer.requireStudent();
		jdbc.update("delete from lms_favourites where student_id = ? and course_id = ?", student, courseId);
	}

}
