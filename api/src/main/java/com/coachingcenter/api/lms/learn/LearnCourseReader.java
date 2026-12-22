package com.coachingcenter.api.lms.learn;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.lms.staff.LmsUploadService;
import com.coachingcenter.api.lms.LmsAccess;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsEnrolmentReader.Enrolment;
import com.coachingcenter.api.lms.LmsExamRef;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsItemState;
import com.coachingcenter.api.lms.LmsSectionDraft;
import com.coachingcenter.api.lms.LmsStanding;

import tools.jackson.databind.ObjectMapper;

/**
 * The reading that every student and public course screen shares: the course status, the card and price, instructors, ratings,
 * favourites and announcements, the sections with each item's state, the progress rows, and the enrolment view (plan sections 6 to 8).
 * Nothing here writes; the services call it and add their own rules.
 */
@Component
public class LearnCourseReader {

	private final JdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final LmsEnrolmentReader enrolments;

	private final LearnExamRefs examRefs;

	private final ObjectMapper json;

	private final Clock clock;

	public LearnCourseReader(JdbcTemplate jdbc, LmsDrafts drafts, LmsEnrolmentReader enrolments, LearnExamRefs examRefs,
			ObjectMapper json, Clock clock) {
		this.jdbc = jdbc;
		this.drafts = drafts;
		this.enrolments = enrolments;
		this.examRefs = examRefs;
		this.json = json;
		this.clock = clock;
	}

	/** One item's progress for a student: the merged ranges watched, done, and when it was opened. */
	public record ItemProgress(UUID itemId, List<int[]> seconds, boolean done, Instant doneAt, Instant lastOpenedAt) {
	}

	public Instant now() {
		return clock.instant();
	}

	public LocalDate today() {
		return LmsStanding.dhakaToday(clock);
	}

	/** The status column of a course, or null when there is no such course. */
	public String statusOf(UUID courseId) {
		List<String> rows = jdbc.queryForList("select status from lms_courses where id = ?", String.class, courseId);
		return rows.isEmpty() ? null : rows.get(0);
	}

	/** The live draft of a published course; 404 for anything else. */
	@Transactional(readOnly = true)
	public LmsCourseDraft publishedDraft(UUID courseId) {
		if (!"PUBLISHED".equals(statusOf(courseId))) {
			throw notFound();
		}
		return drafts.liveCourse(courseId);
	}

	/** The live draft of a course a viewer may read: published, or archived for an enrolled student. Anything else is 404. */
	@Transactional(readOnly = true)
	public LmsCourseDraft readableDraft(UUID courseId, Optional<UUID> student) {
		String status = statusOf(courseId);
		if (status == null || "DRAFT".equals(status)) {
			throw notFound();
		}
		if ("ARCHIVED".equals(status) && !isEnrolled(student, courseId)) {
			throw notFound();
		}
		return drafts.liveCourse(courseId);
	}

	public boolean isEnrolled(Optional<UUID> student, UUID courseId) {
		return student.isPresent() && enrolments.liveOf(student.get(), courseId).isPresent();
	}

	public Optional<Enrolment> liveEnrolment(Optional<UUID> student, UUID courseId) {
		return student.isPresent() ? enrolments.liveOf(student.get(), courseId) : Optional.empty();
	}

	/** Every item of a draft, in section and item order. */
	public static List<LmsItemDraft> flatItems(LmsCourseDraft draft) {
		List<LmsItemDraft> items = new ArrayList<>();
		for (LmsSectionDraft section : draft.sections()) {
			items.addAll(section.items());
		}
		return items;
	}

	/** The course card (plan section 10, the list). */
	@Transactional(readOnly = true)
	public LearnViews.Card card(UUID courseId, LmsCourseDraft draft, Optional<UUID> student, boolean enrolled) {
		List<LmsItemDraft> all = flatItems(draft);
		int classes = (int) all.stream().filter(i -> i.kind() == LmsItemKind.CLASS).count();
		int exams = (int) all.stream().filter(i -> i.kind() == LmsItemKind.EXAM).count();
		int materials = (int) all.stream().filter(i -> i.kind() == LmsItemKind.MATERIAL).count()
				+ all.stream().mapToInt(i -> i.attachments().size()).sum();
		int minutes = all.stream().filter(i -> i.kind() == LmsItemKind.CLASS)
			.mapToInt(i -> i.durationMinutes() == null ? 0 : i.durationMinutes()).sum();
		Map<String, Object> ratings = jdbc.queryForMap(
				"select count(*) as n, avg(rating) as average from lms_reviews where course_id = ? and status = 'APPROVED'", courseId);
		long count = ((Number) ratings.get("n")).longValue();
		Double average = count == 0 ? null : Math.round(((Number) ratings.get("average")).doubleValue() * 10) / 10.0;
		boolean favourite = student.isPresent() && favourite(student.get(), courseId);
		List<LearnViews.InstructorCard> instructors = draft.instructorIds().stream()
			.map(this::instructor)
			.flatMap(Optional::stream)
			.map(i -> new LearnViews.InstructorCard(i.id(), i.nameEn(), i.nameBn(), i.photoUrl()))
			.toList();
		return new LearnViews.Card(courseId, draft.titleEn(), draft.titleBn(), draft.summaryEn(), draft.summaryBn(), draft.coverUrl(),
				draft.categoryId(), pricing(draft, now()), draft.price().signum() > 0 && !draft.paymentOptions().isEmpty(),
				draft.popular(), average, count, classes, exams, materials, minutes, instructors, favourite, enrolled,
				draft.plannedClasses(), draft.plannedExams());
	}

	/** {@code PriceView}: free at price 0; the discount only while it is on. */
	public static LearnViews.Price pricing(LmsCourseDraft draft, Instant now) {
		if (draft.price().signum() <= 0) {
			return new LearnViews.Price(BigDecimal.ZERO, null, null, BigDecimal.ZERO, true, false);
		}
		boolean active = LmsStanding.discountActive(draft.discountPercent(), draft.discountAmount(), draft.discountEndsAt(), now);
		BigDecimal effective = active ? LmsStanding.discounted(draft.price(), draft.discountPercent(), draft.discountAmount())
				: draft.price();
		Integer shown = active
				? LmsStanding.shownPercent(draft.discountPercent(), draft.discountAmount(), draft.price(), effective) : null;
		return new LearnViews.Price(draft.price(), shown, active ? draft.discountEndsAt() : null, effective, false, false);
	}

	/**
	 * The options a student buying today may pick: the available ones only (section 7). Instalments are never discounted: the course
	 * discount is for full payment only.
	 */
	public List<LmsStanding.ResolvedOption> options(LmsCourseDraft draft) {
		if (draft.price().signum() <= 0) {
			return List.of();
		}
		return draft.paymentOptions().stream()
			.map(option -> LmsStanding.resolveOption(option, null, today()))
			.filter(LmsStanding.ResolvedOption::available)
			.toList();
	}

	/** An instructor's profile, with the public address of the photo (null without one). */
	@Transactional(readOnly = true)
	public Optional<LearnViews.Instructor> instructor(UUID id) {
		return jdbc.query("""
				select id, name_en, name_bn, bio_en, bio_bn, photo_stored_name, user_id from lms_instructors where id = ?
				""", (rs, rowNum) -> new LearnViews.Instructor(rs.getObject("id", UUID.class), rs.getString("name_en"),
						rs.getString("name_bn"), rs.getString("bio_en"), rs.getString("bio_bn"),
						LmsUploadService.publicUrl(rs.getString("photo_stored_name")), rs.getObject("user_id", UUID.class), null), id).stream().findFirst();
	}

	public boolean favourite(UUID studentId, UUID courseId) {
		Long count = jdbc.queryForObject("select count(*) from lms_favourites where student_id = ? and course_id = ?", Long.class,
				studentId, courseId);
		return count != null && count > 0;
	}

	/** The sections of a draft, each item with its state for the viewer (plan section 6). */
	public List<LearnViews.Section> sections(LmsCourseDraft draft, LmsStanding.Standing standing, boolean signedIn,
			Map<UUID, ItemProgress> progress) {
		List<LearnViews.Section> out = new ArrayList<>();
		for (LmsSectionDraft section : draft.sections()) {
			List<LearnViews.Item> items = section.items().stream()
				.map(item -> item(item, section.id(), standing, signedIn, progress))
				.toList();
			out.add(new LearnViews.Section(section.id(), section.titleEn(), section.titleBn(), items));
		}
		return out;
	}

	/** One item as the viewer sees it. The state is the rule of {@link LmsAccess#itemState}. */
	public LearnViews.Item item(LmsItemDraft item, UUID sectionId, LmsStanding.Standing standing, boolean signedIn,
			Map<UUID, ItemProgress> progress) {
		LmsItemState state = LmsAccess.itemState(item, standing, signedIn, now());
		ItemProgress mine = progress.get(item.id());
		LearnViews.Exam exam = item.exam() == null ? null : exam(examRefs.refresh(item.exam()));
		LearnViews.Pdf pdf = item.pdf() == null ? null
				: new LearnViews.Pdf(item.pdf().name(), item.pdf().byteSize(), item.pdf().downloadable());
		// Students never get a thumbnail URL (plan section 8).
		return new LearnViews.Item(item.id(), sectionId, item.kind(), item.titleEn(), item.titleBn(), item.free(), item.availableFrom(),
				item.durationMinutes(), item.live(), null, exam, pdf, state, mine != null && mine.done(), watchedPercent(item, mine));
	}

	/** The percent watched: of a class's length when it has one, else 100 once done (plan section 8). */
	public static int watchedPercent(LmsItemDraft item, ItemProgress progress) {
		if (progress == null) {
			return 0;
		}
		int length = item.durationMinutes() == null ? 0 : item.durationMinutes() * 60;
		if (item.kind() == LmsItemKind.CLASS && length > 0) {
			long covered = 0;
			for (int[] range : progress.seconds()) {
				covered += range[1] - range[0];
			}
			return (int) Math.min(100, Math.round(covered * 100.0 / length));
		}
		return progress.done() ? 100 : 0;
	}

	public LearnViews.Exam exam(LmsExamRef ref) {
		return new LearnViews.Exam(ref.id(), ref.scope(), ref.titleEn(), ref.titleBn(), ref.type(), ref.liveAt(), ref.endAt(),
				ref.examCount());
	}

	/** Routine rows: items with a date (an exam by its live time), sorted by that time. */
	public List<LearnViews.RoutineRow> routine(LmsCourseDraft draft) {
		List<LearnViews.RoutineRow> rows = new ArrayList<>();
		for (LmsItemDraft item : flatItems(draft)) {
			Instant at = item.availableFrom();
			if (item.kind() == LmsItemKind.EXAM && item.exam() != null) {
				LmsExamRef exam = examRefs.refresh(item.exam());
				at = exam.liveAt() != null ? exam.liveAt() : item.availableFrom();
			}
			if (at != null) {
				rows.add(new LearnViews.RoutineRow(item.id(), item.kind(), item.titleEn(), item.titleBn(), at, item.live()));
			}
		}
		rows.sort(Comparator.comparing(LearnViews.RoutineRow::at));
		return rows;
	}

	/** Progress rows of a student on a course, keyed by item id. */
	@Transactional(readOnly = true)
	public Map<UUID, ItemProgress> progressOf(UUID studentId, UUID courseId) {
		Map<UUID, ItemProgress> out = new HashMap<>();
		jdbc.query("""
				select item_id, seconds::text as seconds, done, done_at, last_opened_at
				from lms_progress where student_id = ? and course_id = ?
				""", (org.springframework.jdbc.core.RowCallbackHandler) rs -> {
					UUID itemId = rs.getObject("item_id", UUID.class);
					out.put(itemId, new ItemProgress(itemId, ranges(rs.getString("seconds")), rs.getBoolean("done"),
							instant(rs.getTimestamp("done_at")), instant(rs.getTimestamp("last_opened_at"))));
				}, studentId, courseId);
		return out;
	}

	/** The stored seconds as ranges: a JSON array of [from, to] pairs. */
	public List<int[]> ranges(String text) {
		if (text == null || text.isBlank()) {
			return List.of();
		}
		return Arrays.asList(json.readValue(text, int[][].class));
	}

	/** The enrolment view of the student's live enrolment (plan section 7). */
	public LearnViews.EnrolmentView enrolmentView(Enrolment enrolment, LmsCourseDraft draft, LmsStanding.Standing standing,
			Map<UUID, ItemProgress> progress) {
		List<LmsItemDraft> counted = flatItems(draft).stream().filter(i -> i.kind() != LmsItemKind.EXAM).toList();
		int done = (int) counted.stream().filter(i -> progress.containsKey(i.id()) && progress.get(i.id()).done()).count();
		return new LearnViews.EnrolmentView(enrolment.id(), enrolment.courseId(), enrolment.source(), enrolment.plan(),
				standing.status(), enrolment.agreedTotal(), standing.paid(), standing.due(), enrolment.startedAt(),
				enrolment.accessEndsAt(), standing.instalments(), standing.nextDue(), standing.locksOn(),
				new LearnViews.Progress(done, counted.size()));
	}

	/** The standing of an enrolment today. */
	public LmsStanding.Standing standing(Enrolment enrolment) {
		return enrolments.standingOf(enrolment);
	}

	@Transactional(readOnly = true)
	public List<LearnViews.Announcement> announcements(UUID courseId) {
		return jdbc.query("""
				select id, title_en, title_bn, body_en, body_bn, created_at from lms_announcements
				where course_id = ? order by created_at desc
				""", (rs, rowNum) -> new LearnViews.Announcement(rs.getObject("id", UUID.class), rs.getString("title_en"),
						rs.getString("title_bn"), rs.getString("body_en"), rs.getString("body_bn"), instant(rs.getTimestamp("created_at"))),
				courseId);
	}

	/** The 404 of a course, an item or a file the viewer may not see, as the other routes answer it. */
	public static ApiException notFound() {
		return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
	}

	static Instant instant(Timestamp timestamp) {
		return timestamp == null ? null : timestamp.toInstant();
	}

}
