package com.coachingcenter.api.lms.learn;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.lms.LmsCategoryTree;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsEnrolmentStatus;
import com.coachingcenter.api.lms.LmsStanding;
import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Course packages as students see them (docs/courses/course-packages-plan.md, section 4.7). A package is on show while it is published
 * and every course in it is published; otherwise it is not found. A signed-in student also learns which of its courses they already
 * hold, as buying it is refused while they hold one (option a).
 */
@Service
public class LearnPackageService {

	private final JdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final LearnCourseReader reader;

	private final LmsEnrolmentReader enrolments;

	private final LmsCategoryTree tree;

	private final Clock clock;

	public LearnPackageService(JdbcTemplate jdbc, LmsDrafts drafts, LearnCourseReader reader, LmsEnrolmentReader enrolments,
			LmsCategoryTree tree, Clock clock) {
		this.jdbc = jdbc;
		this.drafts = drafts;
		this.reader = reader;
		this.enrolments = enrolments;
		this.tree = tree;
		this.clock = clock;
	}

	/**
	 * The packages on show, by position. {@code category} keeps the packages of that category and its subcategories; {@code course}
	 * keeps the packages that hold that course.
	 */
	@Transactional(readOnly = true)
	public List<Pack> list(String category, String course) {
		Optional<UUID> student = LearnViewer.studentId();
		Set<UUID> wanted = null;
		if (category != null && !category.isBlank()) {
			UUID id = uuidOrNull(category);
			if (id == null) {
				return List.of();
			}
			wanted = tree.branch(id);
		}
		UUID courseId = null;
		if (course != null && !course.isBlank()) {
			courseId = uuidOrNull(course);
			if (courseId == null) {
				return List.of();
			}
		}
		List<Pack> out = new ArrayList<>();
		for (Head head : heads(null)) {
			if (wanted != null && (head.categoryId() == null || !wanted.contains(head.categoryId()))) {
				continue;
			}
			List<UUID> courseIds = courseIds(head.id());
			if (courseId != null && !courseIds.contains(courseId)) {
				continue;
			}
			pack(head, courseIds, student).ifPresent(out::add);
		}
		return out;
	}

	@Transactional(readOnly = true)
	public Pack get(UUID id) {
		List<Head> heads = heads(id);
		if (heads.isEmpty()) {
			throw notFound();
		}
		return pack(heads.get(0), courseIds(id), LearnViewer.studentId()).orElseThrow(LearnPackageService::notFound);
	}

	private Optional<Pack> pack(Head head, List<UUID> courseIds, Optional<UUID> student) {
		if (courseIds.size() < 2) {
			return Optional.empty();
		}
		Set<UUID> published = Set.copyOf(jdbc.queryForList(
				"select id from lms_courses where status = 'PUBLISHED' and id in (" + marks(courseIds.size()) + ")", UUID.class,
				courseIds.toArray()));
		if (published.size() != courseIds.size()) {
			return Optional.empty();
		}
		List<LearnViews.Card> cards = new ArrayList<>();
		List<UUID> held = new ArrayList<>();
		BigDecimal worth = BigDecimal.ZERO;
		for (UUID courseId : courseIds) {
			LmsCourseDraft draft = drafts.liveCourse(courseId);
			boolean holds = student.isPresent() && holds(student.get(), courseId);
			if (holds) {
				held.add(courseId);
			}
			cards.add(reader.card(courseId, draft, student, reader.isEnrolled(student, courseId)));
			worth = worth.add(draft.price());
		}
		Instant now = clock.instant();
		boolean active = LmsStanding.discountActive(head.discountPercent(), head.discountEndsAt(), now);
		BigDecimal effective = active ? LmsStanding.discounted(head.price(), head.discountPercent()) : head.price();
		LearnViews.Price pricing = new LearnViews.Price(head.price(), active ? head.discountPercent() : null,
				active ? head.discountEndsAt() : null, effective, false, false);
		return Optional.of(new Pack(head.id(), head.categoryId(), head.titleEn(), head.titleBn(), head.descriptionEn(),
				head.descriptionBn(), head.coverUrl(), pricing, worth, head.popular(), cards, held, student.isPresent()));
	}

	/** A live, not ended enrolment: the student holds the course and may not buy it again in a package. */
	private boolean holds(UUID studentId, UUID courseId) {
		return enrolments.liveOf(studentId, courseId)
			.map(enrolment -> enrolments.standingOf(enrolment).status() != LmsEnrolmentStatus.ENDED)
			.orElse(false);
	}

	private List<Head> heads(UUID id) {
		String sql = """
				select id, category_id, title_en, title_bn, description_en, description_bn, cover_url, price, discount_percent,
				       discount_ends_at, popular
				from lms_packages
				where status = 'PUBLISHED' and deleted_at is null
				""" + (id == null ? "" : " and id = ?") + " order by position, created_at desc";
		Object[] args = id == null ? new Object[0] : new Object[] { id };
		return jdbc.query(sql, (rs, rowNum) -> {
			Timestamp ends = rs.getTimestamp("discount_ends_at");
			return new Head(rs.getObject("id", UUID.class), rs.getObject("category_id", UUID.class), rs.getString("title_en"),
					rs.getString("title_bn"), rs.getString("description_en"), rs.getString("description_bn"),
					rs.getString("cover_url"), rs.getBigDecimal("price"), (Integer) rs.getObject("discount_percent"),
					ends == null ? null : ends.toInstant(), rs.getBoolean("popular"));
		}, args);
	}

	private List<UUID> courseIds(UUID packageId) {
		return jdbc.queryForList("select course_id from lms_package_courses where package_id = ? order by position", UUID.class,
				packageId);
	}

	private static String marks(int count) {
		return String.join(", ", java.util.Collections.nCopies(count, "?"));
	}

	private static UUID uuidOrNull(String value) {
		try {
			return UUID.fromString(value.trim());
		}
		catch (IllegalArgumentException e) {
			return null;
		}
	}

	private static ApiException notFound() {
		return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
	}

	/**
	 * {@code LmsPackage}: a package on show. {@code worth} is the sum of its courses' own list prices; {@code heldCourseIds} the courses
	 * of it the signed-in student already holds (empty for a visitor).
	 */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Pack(UUID id, UUID categoryId, String titleEn, String titleBn, String descriptionEn, String descriptionBn,
			String coverUrl, LearnViews.Price pricing, BigDecimal worth, boolean popular, List<LearnViews.Card> courses,
			List<UUID> heldCourseIds, boolean signedIn) {
	}

	private record Head(UUID id, UUID categoryId, String titleEn, String titleBn, String descriptionEn, String descriptionBn,
			String coverUrl, BigDecimal price, Integer discountPercent, Instant discountEndsAt, boolean popular) {
	}

}
