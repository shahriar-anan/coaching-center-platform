package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffSupport.actorId;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.notFound;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.validation;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.common.error.FieldErrorDetail;
import com.coachingcenter.api.lms.LmsErrors;

/**
 * Course packages for the staff screens (docs/courses/course-packages-plan.md, section 4). A package is two or more paid, published
 * courses sold together at one price. Saving keeps the package's status; publishing needs two courses at least, every one of them
 * published. A package someone has bought cannot be deleted, only unpublished. Deleting is a soft delete.
 */
@Service
public class LmsPackageService {

	/** The fewest courses a published package holds. */
	static final int MIN_COURSES = 2;

	static final int MAX_COURSES = 30;

	private static final int MAX_TITLE = 300;

	private static final int MAX_COVER = 500;

	private static final String HEAD_SQL = """
			select p.id, p.category_id, p.title_en, p.title_bn, p.description_en, p.description_bn, p.cover_url, p.price,
			       p.discount_percent, p.discount_ends_at, p.popular, p.status, p.position, p.published_at, p.created_at, p.updated_at,
			       (select count(*) from lms_package_orders o where o.package_id = p.id and o.status = 'SUCCEEDED') as sold_count
			from lms_packages p
			""";

	private final JdbcTemplate jdbc;

	private final AuditRecorder audit;

	public LmsPackageService(JdbcTemplate jdbc, AuditRecorder audit) {
		this.jdbc = jdbc;
		this.audit = audit;
	}

	/** Every package that is not deleted, by position then newest first, with its courses. */
	@Transactional(readOnly = true)
	public List<PackageView> list() {
		List<Head> heads = jdbc.query(HEAD_SQL + " where p.deleted_at is null order by p.position, p.created_at desc",
				LmsPackageService::head);
		Map<UUID, List<PackageCourse>> courses = coursesOf(heads.stream().map(Head::id).toList());
		return heads.stream().map(head -> view(head, courses.getOrDefault(head.id(), List.of()))).toList();
	}

	@Transactional(readOnly = true)
	public PackageView get(UUID id) {
		Head head = findHead(id);
		return view(head, coursesOf(List.of(id)).getOrDefault(id, List.of()));
	}

	/** Published, paid courses: the ones a package may hold, newest first. */
	@Transactional(readOnly = true)
	public List<PackageCourse> courseOptions() {
		return jdbc.query("""
				select id, title_en, title_bn, status, price, category_id from lms_courses
				where status = 'PUBLISHED' and price > 0 order by created_at desc
				""", LmsPackageService::course);
	}

	@Transactional
	public PackageView create(PackageInput input) {
		Clean clean = clean(input);
		UUID id = UUID.randomUUID();
		UUID actor = actorId();
		Integer last = jdbc.queryForObject("select coalesce(max(position), -1) from lms_packages where deleted_at is null",
				Integer.class);
		jdbc.update("""
				insert into lms_packages (id, category_id, title_en, title_bn, description_en, description_bn, cover_url, price,
				    discount_percent, discount_ends_at, popular, status, position, created_by, updated_by)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?)
				""", id, clean.categoryId(), clean.titleEn(), clean.titleBn(), clean.descriptionEn(), clean.descriptionBn(),
				clean.coverUrl(), clean.price(), clean.discountPercent(), timestamp(clean.discountEndsAt()), clean.popular(),
				(last == null ? -1 : last) + 1, actor, actor);
		writeCourses(id, clean.courseIds());
		audit.record(LmsStaffAudit.PACKAGE_CREATED, LmsStaffAudit.PACKAGE, id);
		return get(id);
	}

	/** Saves every field. A published package must keep two courses at least. */
	@Transactional
	public PackageView update(UUID id, PackageInput input) {
		Head head = lockHead(id);
		Clean clean = clean(input);
		if ("PUBLISHED".equals(head.status()) && clean.courseIds().size() < MIN_COURSES) {
			throw validation("courseIds", "A published package needs at least " + MIN_COURSES + " courses.");
		}
		jdbc.update("""
				update lms_packages
				set category_id = ?, title_en = ?, title_bn = ?, description_en = ?, description_bn = ?, cover_url = ?, price = ?,
				    discount_percent = ?, discount_ends_at = ?, popular = ?, updated_by = ?, updated_at = now()
				where id = ?
				""", clean.categoryId(), clean.titleEn(), clean.titleBn(), clean.descriptionEn(), clean.descriptionBn(),
				clean.coverUrl(), clean.price(), clean.discountPercent(), timestamp(clean.discountEndsAt()), clean.popular(),
				actorId(), id);
		jdbc.update("delete from lms_package_courses where package_id = ?", id);
		writeCourses(id, clean.courseIds());
		audit.record(LmsStaffAudit.PACKAGE_UPDATED, LmsStaffAudit.PACKAGE, id);
		return get(id);
	}

	/** Puts the package on sale: two courses at least, every one published. */
	@Transactional
	public PackageView publish(UUID id) {
		lockHead(id);
		List<PackageCourse> courses = coursesOf(List.of(id)).getOrDefault(id, List.of());
		if (courses.size() < MIN_COURSES) {
			throw LmsErrors.refuse("packageTooFew");
		}
		if (courses.stream().anyMatch(course -> !"PUBLISHED".equals(course.status()))) {
			throw LmsErrors.refuse("packageCourseOff");
		}
		jdbc.update("""
				update lms_packages set status = 'PUBLISHED', published_at = coalesce(published_at, now()), updated_by = ?,
				    updated_at = now()
				where id = ?
				""", actorId(), id);
		audit.record(LmsStaffAudit.PACKAGE_PUBLISHED, LmsStaffAudit.PACKAGE, id);
		return get(id);
	}

	/** Takes the package off sale. Students who bought it keep their courses. */
	@Transactional
	public PackageView unpublish(UUID id) {
		lockHead(id);
		jdbc.update("update lms_packages set status = 'DRAFT', updated_by = ?, updated_at = now() where id = ?", actorId(), id);
		audit.record(LmsStaffAudit.PACKAGE_UNPUBLISHED, LmsStaffAudit.PACKAGE, id);
		return get(id);
	}

	/** Soft-deletes a package nobody has bought. */
	@Transactional
	public void delete(UUID id) {
		Head head = lockHead(id);
		if (head.soldCount() > 0) {
			throw LmsErrors.refuse("packageSold");
		}
		jdbc.update("""
				update lms_package_orders set status = 'CANCELLED', updated_at = now()
				where package_id = ? and status = 'INITIATED'
				""", id);
		jdbc.update("update lms_packages set deleted_at = now(), status = 'DRAFT', updated_at = now() where id = ?", id);
		audit.record(LmsStaffAudit.PACKAGE_DELETED, LmsStaffAudit.PACKAGE, id);
	}

	/** Sets the positions of the packages to the order of the ids. An unknown or deleted id is skipped. */
	@Transactional
	public void reorder(List<UUID> ids) {
		if (ids == null) {
			throw validation("ids", "Send the package ids in order.");
		}
		int position = 0;
		for (UUID id : ids) {
			if (jdbc.update("update lms_packages set position = ?, updated_at = now() where id = ? and deleted_at is null", position,
					id) > 0) {
				position++;
			}
		}
		audit.record(LmsStaffAudit.PACKAGE_ORDER_CHANGED, LmsStaffAudit.PACKAGE, null);
	}

	private void writeCourses(UUID packageId, List<UUID> courseIds) {
		int position = 0;
		for (UUID courseId : courseIds) {
			jdbc.update("insert into lms_package_courses (package_id, course_id, position) values (?, ?, ?)", packageId, courseId,
					position++);
		}
	}

	private Clean clean(PackageInput input) {
		if (input == null) {
			throw validation("titleEn", "Enter a title.");
		}
		List<FieldErrorDetail> problems = new ArrayList<>();
		String titleEn = text(input.titleEn());
		String titleBn = text(input.titleBn());
		if (titleEn == null) {
			problems.add(new FieldErrorDetail("titleEn", "Enter a title."));
		}
		else if (titleEn.length() > MAX_TITLE) {
			problems.add(new FieldErrorDetail("titleEn", "Use at most " + MAX_TITLE + " characters."));
		}
		if (titleBn == null) {
			problems.add(new FieldErrorDetail("titleBn", "Enter a title."));
		}
		else if (titleBn.length() > MAX_TITLE) {
			problems.add(new FieldErrorDetail("titleBn", "Use at most " + MAX_TITLE + " characters."));
		}
		BigDecimal price = input.price();
		if (price == null || price.signum() <= 0) {
			problems.add(new FieldErrorDetail("price", "Enter a price above zero."));
		}
		else if (price.scale() > 2 || price.compareTo(new BigDecimal("9999999999")) > 0) {
			problems.add(new FieldErrorDetail("price", "Enter a valid price."));
		}
		Integer discount = input.discountPercent();
		if (discount != null && (discount < 1 || discount > 99)) {
			problems.add(new FieldErrorDetail("discountPercent", "Use a discount from 1 to 99 percent."));
		}
		String cover = text(input.coverUrl());
		if (cover != null && cover.length() > MAX_COVER) {
			problems.add(new FieldErrorDetail("coverUrl", "Use a shorter link."));
		}
		UUID categoryId = input.categoryId();
		if (categoryId != null) {
			Integer live = jdbc.queryForObject("select count(*) from lms_categories where id = ? and deleted_at is null",
					Integer.class, categoryId);
			if (live == null || live == 0) {
				problems.add(new FieldErrorDetail("categoryId", "Choose a category."));
			}
		}
		List<UUID> courseIds = input.courseIds() == null ? List.of() : new ArrayList<>(new LinkedHashSet<>(input.courseIds()));
		courseIds.removeIf(java.util.Objects::isNull);
		if (courseIds.size() > MAX_COURSES) {
			problems.add(new FieldErrorDetail("courseIds", "Use at most " + MAX_COURSES + " courses."));
		}
		else if (!courseIds.isEmpty()) {
			Integer allowed = jdbc.queryForObject(
					"select count(*) from lms_courses where id in (" + marks(courseIds.size()) + ") and status = 'PUBLISHED' and price > 0",
					Integer.class, courseIds.toArray());
			if (allowed == null || allowed != courseIds.size()) {
				problems.add(new FieldErrorDetail("courseIds", "Only paid, published courses can go in a package."));
			}
		}
		if (!problems.isEmpty()) {
			throw validation(problems);
		}
		Instant endsAt = discount == null ? null : input.discountEndsAt();
		return new Clean(categoryId, titleEn, titleBn, blank(input.descriptionEn()), blank(input.descriptionBn()), cover,
				price.setScale(2, RoundingMode.HALF_UP), discount, endsAt, Boolean.TRUE.equals(input.popular()), courseIds);
	}

	private Head findHead(UUID id) {
		List<Head> rows = jdbc.query(HEAD_SQL + " where p.id = ? and p.deleted_at is null", LmsPackageService::head, id);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	private Head lockHead(UUID id) {
		List<UUID> locked = jdbc.queryForList("select id from lms_packages where id = ? and deleted_at is null for update",
				UUID.class, id);
		if (locked.isEmpty()) {
			throw notFound();
		}
		return findHead(id);
	}

	private Map<UUID, List<PackageCourse>> coursesOf(List<UUID> packageIds) {
		if (packageIds.isEmpty()) {
			return Map.of();
		}
		List<Linked> rows = jdbc.query("""
				select pc.package_id, c.id, c.title_en, c.title_bn, c.status, c.price, c.category_id, pc.position
				from lms_package_courses pc join lms_courses c on c.id = pc.course_id
				where pc.package_id in (%s)
				order by pc.position
				""".formatted(marks(packageIds.size())), (rs, rowNum) -> new Linked(rs.getObject("package_id", UUID.class),
				course(rs, rowNum)), packageIds.toArray());
		return rows.stream().collect(Collectors.groupingBy(Linked::packageId, Collectors.mapping(Linked::course,
				Collectors.toList())));
	}

	private static PackageView view(Head head, List<PackageCourse> courses) {
		BigDecimal worth = courses.stream().map(PackageCourse::price).reduce(BigDecimal.ZERO, BigDecimal::add);
		return new PackageView(head.id(), head.categoryId(), head.titleEn(), head.titleBn(), head.descriptionEn(),
				head.descriptionBn(), head.coverUrl(), head.price(), head.discountPercent(), head.discountEndsAt(), head.popular(),
				head.status(), head.position(), courses, worth, head.soldCount(), head.publishedAt(), head.createdAt(),
				head.updatedAt());
	}

	private static Head head(ResultSet rs, int rowNum) throws SQLException {
		return new Head(rs.getObject("id", UUID.class), rs.getObject("category_id", UUID.class), rs.getString("title_en"),
				rs.getString("title_bn"), rs.getString("description_en"), rs.getString("description_bn"), rs.getString("cover_url"),
				rs.getBigDecimal("price"), (Integer) rs.getObject("discount_percent"), instant(rs.getTimestamp("discount_ends_at")),
				rs.getBoolean("popular"), rs.getString("status"), rs.getInt("position"), instant(rs.getTimestamp("published_at")),
				instant(rs.getTimestamp("created_at")), instant(rs.getTimestamp("updated_at")), rs.getLong("sold_count"));
	}

	private static PackageCourse course(ResultSet rs, int rowNum) throws SQLException {
		return new PackageCourse(rs.getObject("id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"),
				rs.getString("status"), rs.getBigDecimal("price"), rs.getObject("category_id", UUID.class));
	}

	private static Instant instant(Timestamp value) {
		return value == null ? null : value.toInstant();
	}

	private static Timestamp timestamp(Instant value) {
		return value == null ? null : Timestamp.from(value);
	}

	private static String text(String value) {
		return value == null || value.isBlank() ? null : value.trim();
	}

	private static String blank(String value) {
		return value == null ? "" : value.trim();
	}

	/** The placeholders of an IN list of {@code count} values. */
	static String marks(int count) {
		return String.join(", ", java.util.Collections.nCopies(count, "?"));
	}

	/** What the editor sends. Every field is saved; a missing list of courses saves none. */
	public record PackageInput(UUID categoryId, String titleEn, String titleBn, String descriptionEn, String descriptionBn,
			String coverUrl, BigDecimal price, Integer discountPercent, Instant discountEndsAt, Boolean popular,
			List<UUID> courseIds) {
	}

	/** A package as the staff screens show it. {@code worth} is the sum of its courses' own prices. */
	public record PackageView(UUID id, UUID categoryId, String titleEn, String titleBn, String descriptionEn, String descriptionBn,
			String coverUrl, BigDecimal price, Integer discountPercent, Instant discountEndsAt, boolean popular, String status,
			int position, List<PackageCourse> courses, BigDecimal worth, long soldCount, Instant publishedAt, Instant createdAt,
			Instant updatedAt) {
	}

	/** A course of a package, or one the editor may add. */
	public record PackageCourse(UUID id, String titleEn, String titleBn, String status, BigDecimal price, UUID categoryId) {
	}

	private record Head(UUID id, UUID categoryId, String titleEn, String titleBn, String descriptionEn, String descriptionBn,
			String coverUrl, BigDecimal price, Integer discountPercent, Instant discountEndsAt, boolean popular, String status,
			int position, Instant publishedAt, Instant createdAt, Instant updatedAt, long soldCount) {
	}

	private record Linked(UUID packageId, PackageCourse course) {
	}

	private record Clean(UUID categoryId, String titleEn, String titleBn, String descriptionEn, String descriptionBn,
			String coverUrl, BigDecimal price, Integer discountPercent, Instant discountEndsAt, boolean popular,
			List<UUID> courseIds) {
	}

}
