package com.coachingcenter.api.lms.money;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.MutableClock;
import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.exams.FakeLiveExamPaymentGateway;
import com.coachingcenter.api.lms.LmsAccessKind;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsTestData;

/**
 * Course package orders (docs/courses/course-packages-plan.md, section 4.3): the price with its discount, one enrolment and one
 * payment per course split by list price, and the refusals. Against real PostgreSQL, rolled back after each test.
 */
@SpringBootTest
@Transactional
@Import(LmsOrderIT.ClockConfig.class)
class LmsPackageOrderIT extends PostgresIntegrationTest {

	private static final Instant NOW = Instant.parse("2026-11-20T06:00:00Z");

	@Autowired
	private LmsPackageOrderService orders;

	@Autowired
	private FakeLiveExamPaymentGateway gateway;

	@Autowired
	private MutableClock clock;

	@Autowired
	private JdbcTemplate jdbc;

	private UUID creator;

	private UUID student;

	private UUID category;

	@BeforeEach
	void setUp() {
		clock.set(NOW);
		gateway.reset();
		creator = LmsTestData.user(jdbc, "MASTER_ADMIN");
		student = LmsTestData.user(jdbc, "STUDENT");
		category = LmsTestData.category(jdbc, "Law", "আইন");
	}

	@Test
	void payingAPackageEnrolsInEveryCourseWithTheAmountSplitByListPrice() {
		UUID civil = course(new BigDecimal("3000"), "PUBLISHED");
		UUID criminal = course(new BigDecimal("1000"), "PUBLISHED");
		UUID pack = pack(new BigDecimal("3000"), null, "PUBLISHED", civil, criminal);

		LmsOrderStarted started = orders.initiate(student, pack, null);
		assertThat(started.amount()).isEqualByComparingTo("3000.00");

		LmsPackageOrderService.Result result = orders.ipn(started.tranId(), null, "val-1");

		assertThat(result.status()).isEqualTo("SUCCEEDED");
		assertThat(result.courses()).hasSize(2);
		assertThat(share(civil)).isEqualByComparingTo("2250.00");
		assertThat(share(criminal)).isEqualByComparingTo("750.00");
		assertThat(jdbc.queryForObject("select source from lms_enrolments where course_id = ?", String.class, civil))
			.isEqualTo("PACKAGE");
		assertThat(jdbc.queryForObject("select count(*) from lms_payments where package_order_id = ?", Integer.class,
				started.orderId())).isEqualTo(2);

		orders.ipn(started.tranId(), null, "val-1");
		assertThat(jdbc.queryForObject("select count(*) from lms_enrolments where student_id = ?", Integer.class, student))
			.isEqualTo(2);
	}

	@Test
	void aDiscountInForceLowersThePrice() {
		UUID pack = pack(new BigDecimal("5000"), 20, "PUBLISHED", course(new BigDecimal("3000"), "PUBLISHED"),
				course(new BigDecimal("4000"), "PUBLISHED"));

		assertThat(orders.initiate(student, pack, null).amount()).isEqualByComparingTo("4000.00");
	}

	@Test
	void holdingACourseOfThePackageRefusesIt() {
		UUID civil = course(new BigDecimal("3000"), "PUBLISHED");
		UUID pack = pack(new BigDecimal("3500"), null, "PUBLISHED", civil, course(new BigDecimal("1000"), "PUBLISHED"));
		LmsTestData.enrolment(jdbc, civil, student, creator, new BigDecimal("3000"), List.of());

		assertThatThrownBy(() -> orders.initiate(student, pack, null)).isInstanceOf(ApiException.class)
			.hasMessage("courses.errors.packageCourseOwned");
	}

	@Test
	void aDraftPackageOrOneWithAnArchivedCourseIsNotOnSale() {
		UUID draft = pack(new BigDecimal("3500"), null, "DRAFT", course(new BigDecimal("3000"), "PUBLISHED"),
				course(new BigDecimal("1000"), "PUBLISHED"));
		UUID archived = pack(new BigDecimal("3500"), null, "PUBLISHED", course(new BigDecimal("3000"), "ARCHIVED"),
				course(new BigDecimal("1000"), "PUBLISHED"));

		assertThatThrownBy(() -> orders.initiate(student, draft, null)).hasMessage("courses.errors.notOnSale");
		assertThatThrownBy(() -> orders.initiate(student, archived, null)).hasMessage("courses.errors.notOnSale");
	}

	@Test
	void theSplitAddsUpToTheAmountExactly() {
		List<LmsPackageOrderTx.Part> parts = LmsPackageOrderTx.split(
				List.of(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID()),
				List.of(new BigDecimal("1000"), new BigDecimal("1000"), new BigDecimal("1000")), new BigDecimal("1000.00"));

		assertThat(parts).extracting(LmsPackageOrderTx.Part::amount)
			.containsExactly(new BigDecimal("333.33"), new BigDecimal("333.33"), new BigDecimal("333.34"));
	}

	private BigDecimal share(UUID course) {
		return jdbc.queryForObject("select agreed_total from lms_enrolments where course_id = ? and student_id = ?",
				BigDecimal.class, course, student);
	}

	private UUID course(BigDecimal price, String status) {
		LmsCourseDraft draft = new LmsCourseDraft("Course", "কোর্স", "", "", "", "", category, null, price, null, null, false, 3,
				new LmsAccessRule(LmsAccessKind.NONE, null, null), null, List.of(), List.of(), null, List.of(), null, null, null);
		return LmsTestData.course(jdbc, creator, draft, status);
	}

	private UUID pack(BigDecimal price, Integer discount, String status, UUID... courses) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into lms_packages (id, category_id, title_en, title_bn, price, discount_percent, discount_ends_at, status,
				    created_by)
				values (?, ?, 'Bundle', 'বান্ডেল', ?, ?, ?, ?, ?)
				""", id, category, price, discount,
				discount == null ? null : java.sql.Timestamp.from(Instant.parse("2027-01-01T00:00:00Z")), status, creator);
		int position = 0;
		for (UUID course : courses) {
			jdbc.update("insert into lms_package_courses (package_id, course_id, position) values (?, ?, ?)", id, course,
					position++);
		}
		return id;
	}

}
