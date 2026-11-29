package com.coachingcenter.api.lms.money;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsEnrolmentStatus;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.offline.PaymentRecordService;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Course payments in Payment records (G1), the names on course payments (G6) and one student's enrolments for the staff student page (G3).
 * A System Admin's correction waits for the Master Admin, who approves it; nobody decides a correction they asked for. The days are
 * relative to today in Dhaka, so the office's no-future-payment rule runs on the real clock. Rolled back after each test.
 */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Transactional
class LmsCoursePaymentRecordsIT extends PostgresIntegrationTest {

	private static final String PASSWORD = "password1";

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private static final BigDecimal TOTAL = new BigDecimal("10000");

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private ObjectMapper json;

	@Autowired
	private PaymentRecordService records;

	@Autowired
	private LmsOfficeService office;

	@Autowired
	private LmsEnrolmentReader enrolments;

	/** Stands in for the real grant writer; the calls it gets are the ones a correction must make. */
	@MockitoBean
	private LmsExamGrantService examGrants;

	private LocalDate today;

	private UUID master;

	private UUID sysAdmin;

	private UUID student;

	private UUID course;

	private UUID enrolment;

	private String masterToken;

	private String sysToken;

	private String studentToken;

	private String instructorToken;

	@BeforeEach
	void setUp() throws Exception {
		today = LocalDate.now(DHAKA);
		master = LmsTestData.user(jdbc, "MASTER_ADMIN");
		jdbc.update("INSERT INTO admin_profiles (user_id, full_name) VALUES (?, ?)", master, "Office Master");
		sysAdmin = LmsTestData.user(jdbc, "SYSTEM_ADMIN");
		jdbc.update("INSERT INTO admin_profiles (user_id, full_name) VALUES (?, ?)", sysAdmin, "Office Staff");
		student = LmsTestData.user(jdbc, "STUDENT");
		jdbc.update("INSERT INTO student_profiles (user_id, full_name, student_code) VALUES (?, ?, ?)", student, "Asha Begum",
				"S" + student.toString().substring(0, 8));
		UUID instructor = LmsTestData.user(jdbc, "INSTRUCTOR");
		for (UUID user : List.of(master, sysAdmin, student, instructor)) {
			jdbc.update("update users set password_hash = ? where id = ?", passwords.encode(PASSWORD), user);
		}
		masterToken = token(master);
		sysToken = token(sysAdmin);
		studentToken = token(student);
		instructorToken = token(instructor);

		UUID category = LmsTestData.category(jdbc, "Law", "আইন");
		course = LmsTestData.course(jdbc, master, LmsTestData.draft("Constitution", TOTAL, 3, category, List.of()), "PUBLISHED");
		enrolment = LmsTestData.enrolment(jdbc, course, student, master, TOTAL, List.of(
				new LmsTestData.Part(new BigDecimal("4000"), today.minusDays(30)),
				new LmsTestData.Part(new BigDecimal("6000"), today.plusDays(30))));
	}

	@Test
	void anOfficePaymentIsACourseRowNamedByItsRecorderAndItsCourse() throws Exception {
		UUID payment = office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("4000", "CASH", today));
		String receipt = receipt(payment);

		JsonNode row = rowOf(getJson(masterToken, "/api/v1/payment-records?kind=COURSE&q=" + receipt), payment);
		assertThat(row).isNotNull();
		assertThat(row.get("kind").asText()).isEqualTo("COURSE");
		assertThat(row.get("direction").asText()).isEqualTo("INCOME");
		assertThat(row.get("itemType").asText()).isEqualTo("COURSE");
		assertThat(row.get("itemId").asText()).isEqualTo(course.toString());
		assertThat(row.get("itemNameEn").asText()).isEqualTo("Constitution");
		assertThat(row.get("personName").asText()).isEqualTo("Asha Begum");
		assertThat(row.get("recordedByName").asText()).isEqualTo("Office Master");
		assertThat(row.get("method").asText()).isEqualTo("CASH");
		assertThat(row.get("amount").decimalValue()).isEqualByComparingTo("4000");
		assertThat(row.get("status").asText()).isEqualTo("APPROVED");
		assertThat(row.get("editable").asBoolean()).isTrue();
		assertThat(row.hasNonNull("correctedAt")).isFalse();

		// The direction and item filters see it; the money-out filter does not.
		assertThat(idsOf(getJson(masterToken, "/api/v1/payment-records?kind=COURSE&direction=INCOME&q=" + receipt))).contains(payment.toString());
		assertThat(idsOf(getJson(masterToken, "/api/v1/payment-records?kind=COURSE&direction=EXPENSE&q=" + receipt)))
			.doesNotContain(payment.toString());
		assertThat(idsOf(getJson(masterToken, "/api/v1/payment-records?item=COURSE&q=" + receipt))).contains(payment.toString());

		// The student's own payments do not name the staff member.
		JsonNode mine = rowOf(getJson(studentToken, "/api/v1/me/lms/payments"), payment);
		assertThat(mine).isNotNull();
		assertThat(mine.hasNonNull("recordedBy")).isFalse();
	}

	@Test
	void anOnlinePaymentIsListedButNotEditableAndARefundIsNotListed() throws Exception {
		UUID online = onlinePayment(new BigDecimal("1000"));
		UUID refund = LmsTestData.payment(jdbc, enrolment, new BigDecimal("500"), today, true, master);

		JsonNode row = rowOf(getJson(masterToken, "/api/v1/payment-records?kind=COURSE&q=" + receipt(online)), online);
		assertThat(row).isNotNull();
		assertThat(row.get("method").asText()).isEqualTo("ONLINE");
		assertThat(row.get("editable").asBoolean()).isFalse();
		assertThat(row.get("recordedByName").asText()).isEmpty();

		assertThat(idsOf(getJson(masterToken, "/api/v1/payment-records?kind=COURSE&q=" + receipt(refund)))).doesNotContain(refund.toString());

		// The student sees an online payment with no recorder.
		JsonNode mine = rowOf(getJson(studentToken, "/api/v1/me/lms/payments"), online);
		assertThat(mine).isNotNull();
		assertThat(mine.hasNonNull("recordedBy")).isFalse();
	}

	@Test
	void aSystemAdminsCorrectionWaitsForTheMasterAdminWhoApprovesIt() throws Exception {
		UUID payment = office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("4000", "CASH", today));

		MvcResult proposed = mockMvc.perform(post("/api/v1/payment-records/COURSE/" + payment + "/edits")
			.header("Authorization", "Bearer " + sysToken)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"amount\":\"3000\",\"reason\":\"Wrong amount typed\"}"))
			.andExpect(status().isOk())
			.andReturn();
		JsonNode edit = json.readTree(proposed.getResponse().getContentAsString());
		String editId = edit.get("id").asText();
		assertThat(edit.get("status").asText()).isEqualTo("PENDING");
		assertThat(enrolments.paid(enrolment)).isEqualByComparingTo("4000");
		assertThat(idsOf(getJson(masterToken, "/api/v1/payment-records/edits?status=PENDING"))).contains(editId);

		// The System Admin cannot approve or reject it, and nothing changes.
		mockMvc.perform(post("/api/v1/payment-edits/" + editId + "/reject").header("Authorization", "Bearer " + sysToken)
			.contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"No\"}"))
			.andExpect(status().isForbidden());
		mockMvc.perform(post("/api/v1/payment-edits/" + editId + "/finalize").header("Authorization", "Bearer " + sysToken))
			.andExpect(status().isForbidden());
		assertThat(enrolments.paid(enrolment)).isEqualByComparingTo("4000");

		mockMvc.perform(post("/api/v1/payment-edits/" + editId + "/finalize").header("Authorization", "Bearer " + masterToken))
			.andExpect(status().isOk());

		assertThat(enrolments.paid(enrolment)).isEqualByComparingTo("3000");
		assertThat(jdbc.queryForObject("select amount from lms_payments where id = ?", BigDecimal.class, payment)).isEqualByComparingTo("3000");
		JsonNode row = rowOf(getJson(masterToken, "/api/v1/payment-records?kind=COURSE&q=" + receipt(payment)), payment);
		assertThat(row.get("amount").decimalValue()).isEqualByComparingTo("3000");
		assertThat(row.hasNonNull("correctedAt")).isTrue();
	}

	@Test
	void aCorrectionIsNotMadeOnAnOnlinePaymentOrARefund() throws Exception {
		UUID online = onlinePayment(new BigDecimal("1000"));
		UUID refund = LmsTestData.payment(jdbc, enrolment, new BigDecimal("500"), today, true, master);

		mockMvc.perform(post("/api/v1/payment-records/COURSE/" + online + "/edits").header("Authorization", "Bearer " + masterToken)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"amount\":\"900\",\"reason\":\"Changed\"}"))
			.andExpect(status().isConflict());
		mockMvc.perform(post("/api/v1/payment-records/COURSE/" + refund + "/edits").header("Authorization", "Bearer " + masterToken)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"amount\":\"900\",\"reason\":\"Changed\"}"))
			.andExpect(status().isNotFound());
	}

	@Test
	void theStaffPaymentListNamesTheStudentAsAnObject() throws Exception {
		UUID payment = office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("100", "CASH", today));

		JsonNode who = rowOf(getJson(masterToken, "/api/v1/staff/lms/payments"), payment).get("student");
		assertThat(who.get("id").asText()).isEqualTo(student.toString());
		assertThat(who.get("name").asText()).isNotBlank();
		assertThat(who.get("phone").asText()).isNotBlank();
	}

	@Test
	void aCorrectionCannotGoBelowWhatWasRefunded() throws Exception {
		UUID payment = office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("4000", "CASH", today));
		office.refund(enrolment, master, new BigDecimal("3000"), "Returned");

		mockMvc.perform(post("/api/v1/payment-records/COURSE/" + payment + "/edits").header("Authorization", "Bearer " + masterToken)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"amount\":\"2999\",\"reason\":\"Too low\"}"))
			.andExpect(status().isBadRequest());
		assertThat(jdbc.queryForObject("select amount from lms_payments where id = ?", BigDecimal.class, payment)).isEqualByComparingTo("4000");
	}

	@Test
	void aCorrectionCannotGoPastWhatIsOwedOrPastToday() throws Exception {
		// 4000 paid of 10000: the most the payment can be is 10000 (what it is now plus 6000 still owed).
		UUID payment = office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("4000", "CASH", today));

		mockMvc.perform(post("/api/v1/payment-records/COURSE/" + payment + "/edits").header("Authorization", "Bearer " + masterToken)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"amount\":\"10001\",\"reason\":\"Too much\"}"))
			.andExpect(status().isBadRequest());
		assertThat(enrolments.paid(enrolment)).isEqualByComparingTo("4000");

		mockMvc.perform(post("/api/v1/payment-records/COURSE/" + payment + "/edits").header("Authorization", "Bearer " + masterToken)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"amount\":\"10000\",\"reason\":\"Whole fee\"}"))
			.andExpect(status().isOk());
		assertThat(enrolments.paid(enrolment)).isEqualByComparingTo("10000");
	}

	@Test
	void aVoidedCoursePaymentIsNotCorrected() throws Exception {
		UUID payment = office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("4000", "CASH", today));
		office.voidPayment(payment, master, "Entered twice");

		mockMvc.perform(post("/api/v1/payment-records/COURSE/" + payment + "/edits").header("Authorization", "Bearer " + masterToken)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"amount\":\"3000\",\"reason\":\"Changed\"}"))
			.andExpect(status().isConflict());
		JsonNode row = rowOf(getJson(masterToken, "/api/v1/payment-records?kind=COURSE&q=" + receipt(payment)), payment);
		assertThat(row.get("status").asText()).isEqualTo("VOIDED");
	}

	@Test
	void aCorrectionKeepsTheStandingRightAndBringsTheGrantsIntoLine() throws Exception {
		UUID payment = office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("4000", "CASH", today));
		assertThat(enrolments.standingOf(enrolments.byId(enrolment).orElseThrow()).status()).isEqualTo(LmsEnrolmentStatus.ACTIVE);

		// Taking 1000 off leaves the first instalment (due 30 days ago, grace 3 days) unpaid: the enrolment locks.
		clearInvocations(examGrants);
		mockMvc.perform(post("/api/v1/payment-records/COURSE/" + payment + "/edits").header("Authorization", "Bearer " + masterToken)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"amount\":\"3000\",\"reason\":\"Partly refunded by hand\"}"))
			.andExpect(status().isOk());

		assertThat(enrolments.standingOf(enrolments.byId(enrolment).orElseThrow()).status()).isEqualTo(LmsEnrolmentStatus.LOCKED);
		verify(examGrants).sync(enrolment);
	}

	@Test
	void aPaymentByAStaffMemberWithoutAProfileHasAnEmptyName() throws Exception {
		UUID unnamed = LmsTestData.user(jdbc, "MASTER_ADMIN");
		UUID payment = office.recordPayment(enrolment, unnamed, Role.MASTER_ADMIN, input("100", "BKASH", today));

		JsonNode row = rowOf(getJson(masterToken, "/api/v1/payment-records?kind=COURSE&q=" + receipt(payment)), payment);
		assertThat(row.get("recordedByName").asText()).isEmpty();
		JsonNode mine = rowOf(getJson(studentToken, "/api/v1/me/lms/payments"), payment);
		assertThat(mine.hasNonNull("recordedBy")).isFalse();
	}

	@Test
	void aStudentsEnrolmentsAcrossCoursesGoToStaffNewestFirstButNotToInstructors() throws Exception {
		UUID category = LmsTestData.category(jdbc, "Evidence", "সাক্ষ্য");
		UUID other = LmsTestData.course(jdbc, master, LmsTestData.draft("Evidence Act", new BigDecimal("3000"), 3, category, List.of()),
				"PUBLISHED");
		UUID otherEnrolment = LmsTestData.enrolment(jdbc, other, student, master, new BigDecimal("3000"),
				List.of(new LmsTestData.Part(new BigDecimal("3000"), today.plusDays(10))));
		Instant now = Instant.now();
		jdbc.update("update lms_enrolments set started_at = ? where id = ?", Timestamp.from(now.minus(2, ChronoUnit.DAYS)), enrolment);
		jdbc.update("update lms_enrolments set started_at = ? where id = ?", Timestamp.from(now.minus(1, ChronoUnit.DAYS)), otherEnrolment);

		JsonNode rows = getJson(masterToken, "/api/v1/staff/lms/students/" + student + "/enrolments");
		assertThat(rows).hasSize(2);
		assertThat(rows.get(0).get("id").asText()).isEqualTo(otherEnrolment.toString());
		assertThat(rows.get(1).get("id").asText()).isEqualTo(enrolment.toString());
		assertThat(rows.get(1).get("courseId").asText()).isEqualTo(course.toString());
		assertThat(rows.get(1).get("courseTitleEn").asText()).isEqualTo("Constitution");
		assertThat(rows.get(1).get("courseTitleBn").asText()).isEqualTo("কোর্স");
		assertThat(rows.get(1).get("student").get("name").asText()).isEqualTo("Asha Begum");
		assertThat(rows.get(1).get("due").decimalValue()).isEqualByComparingTo("10000");
		assertThat(rows.get(0).get("due").decimalValue()).isEqualByComparingTo("3000");

		// A System Admin reads it too; an Instructor and a student do not; an unknown student is not found.
		assertThat(idsOf(getJson(sysToken, "/api/v1/staff/lms/students/" + student + "/enrolments"))).hasSize(2);
		mockMvc.perform(get("/api/v1/staff/lms/students/" + student + "/enrolments").header("Authorization", "Bearer " + instructorToken))
			.andExpect(status().isForbidden());
		mockMvc.perform(get("/api/v1/staff/lms/students/" + student + "/enrolments").header("Authorization", "Bearer " + studentToken))
			.andExpect(status().isForbidden());
		mockMvc.perform(get("/api/v1/staff/lms/students/" + UUID.randomUUID() + "/enrolments").header("Authorization",
				"Bearer " + masterToken)).andExpect(status().isNotFound());
	}

	// ---- helpers -----------------------------------------------------------------------------------------------------------

	private static LmsOfficeService.LmsRecordPaymentInput input(String amount, String method, LocalDate paidOn) {
		return new LmsOfficeService.LmsRecordPaymentInput(new BigDecimal(amount), method, "ref-1", paidOn, null);
	}

	/** An online payment on the enrolment, as the gateway records one (SSLCOMMERZ, no recorder). */
	private UUID onlinePayment(BigDecimal amount) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO lms_payments (id, enrolment_id, amount, method, reference, paid_on, receipt_no, refund)
				VALUES (?, ?, ?, 'SSLCOMMERZ', ?, ?, ?, false)
				""", id, enrolment, amount, "TRAN-" + id, today, "CRT-" + id.toString().substring(0, 12));
		return id;
	}

	private String receipt(UUID payment) {
		return jdbc.queryForObject("select receipt_no from lms_payments where id = ?", String.class, payment);
	}

	private String token(UUID userId) throws Exception {
		String phone = jdbc.queryForObject("select phone from users where id = ?", String.class, userId);
		String body = mockMvc.perform(post("/api/v1/auth/login").header("X-Client-Type", "mobile")
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"identifier\":\"" + phone + "\",\"password\":\"" + PASSWORD + "\"}"))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		Matcher token = Pattern.compile("\"accessToken\":\"([^\"]+)\"").matcher(body);
		if (!token.find()) {
			throw new IllegalStateException("Sign-in gave no token: " + body);
		}
		return token.group(1);
	}

	private JsonNode getJson(String token, String path) throws Exception {
		return json.readTree(mockMvc.perform(get(path).header("Authorization", "Bearer " + token))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString());
	}

	/** The row of a payment in a list, or null. The database is shared, so a list is searched by id. */
	private static JsonNode rowOf(JsonNode rows, UUID id) {
		for (JsonNode row : rows) {
			if (id.toString().equals(row.get("id").asText())) {
				return row;
			}
		}
		return null;
	}

	private static Set<String> idsOf(JsonNode rows) {
		Set<String> ids = new HashSet<>();
		for (JsonNode row : rows) {
			ids.add(row.get("id").asText());
		}
		return ids;
	}

}
