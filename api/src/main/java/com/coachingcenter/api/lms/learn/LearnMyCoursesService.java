package com.coachingcenter.api.lms.learn;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsEnrolmentReader.Enrolment;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsItemState;
import com.coachingcenter.api.lms.LmsStanding;

/**
 * My courses (plan section 10): each live enrolment with its progress, the item to continue with, and the next dated item. The rules
 * of "continue" and "next" are the preview's (contracts section 3).
 */
@Service
public class LearnMyCoursesService {

	private final JdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final LmsEnrolmentReader enrolments;

	private final LearnCourseReader reader;

	public LearnMyCoursesService(JdbcTemplate jdbc, LmsDrafts drafts, LmsEnrolmentReader enrolments, LearnCourseReader reader) {
		this.jdbc = jdbc;
		this.drafts = drafts;
		this.enrolments = enrolments;
		this.reader = reader;
	}

	@Transactional(readOnly = true)
	public List<LearnViews.MyCourse> myCourses() {
		UUID student = LearnViewer.requireStudent();
		List<UUID> ids = jdbc.queryForList("""
				select id from lms_enrolments where student_id = ? and revoked_at is null order by started_at
				""", UUID.class, student);
		List<LearnViews.MyCourse> out = new ArrayList<>();
		for (UUID id : ids) {
			Optional<Enrolment> enrolment = enrolments.byId(id);
			if (enrolment.isEmpty()) {
				continue;
			}
			out.add(view(student, enrolment.get()));
		}
		return out;
	}

	private LearnViews.MyCourse view(UUID student, Enrolment enrolment) {
		UUID courseId = enrolment.courseId();
		LmsCourseDraft draft = drafts.liveCourse(courseId);
		LmsStanding.Standing standing = reader.standing(enrolment);
		Map<UUID, LearnCourseReader.ItemProgress> progress = reader.progressOf(student, courseId);
		List<LearnViews.Item> items = new ArrayList<>();
		for (LearnViews.Section section : reader.sections(draft, standing, true, progress)) {
			items.addAll(section.items());
		}
		LearnViews.Item continueItem = items.stream()
			.filter(i -> progress.containsKey(i.id()) && !i.done() && i.state() == LmsItemState.OPEN)
			.max(Comparator.comparing((LearnViews.Item i) -> progress.get(i.id()).lastOpenedAt(),
					Comparator.nullsFirst(Comparator.<Instant>naturalOrder())))
			.orElseGet(() -> items.stream()
				.filter(i -> i.state() == LmsItemState.OPEN && !i.done() && i.kind() != LmsItemKind.EXAM)
				.findFirst()
				.orElse(null));
		LearnViews.Item nextItem = items.stream()
			.filter(i -> i.state() == LmsItemState.SOON && i.availableFrom() != null)
			.min(Comparator.comparing(LearnViews.Item::availableFrom))
			.orElse(null);
		return new LearnViews.MyCourse(
				reader.card(courseId, draft, Optional.of(student), true),
				reader.enrolmentView(enrolment, draft, standing, progress),
				continueItem == null ? null
						: new LearnViews.ContinueItem(continueItem.id(), continueItem.titleEn(), continueItem.titleBn(), continueItem.kind()),
				nextItem == null ? null
						: new LearnViews.NextItem(nextItem.id(), nextItem.titleEn(), nextItem.titleBn(), nextItem.availableFrom(),
								nextItem.live()),
				fromPackage(enrolment.id()));
	}

	/** The package that made the enrolment, when a package purchase made it. */
	private LearnViews.PackageRef fromPackage(UUID enrolmentId) {
		List<LearnViews.PackageRef> rows = jdbc.query("""
				select p.id, p.title_en, p.title_bn
				from lms_enrolments e join lms_package_orders o on o.id = e.package_order_id join lms_packages p on p.id = o.package_id
				where e.id = ?
				""", (rs, rowNum) -> new LearnViews.PackageRef(rs.getObject("id", UUID.class), rs.getString("title_en"),
				rs.getString("title_bn")), enrolmentId);
		return rows.isEmpty() ? null : rows.get(0);
	}

}
