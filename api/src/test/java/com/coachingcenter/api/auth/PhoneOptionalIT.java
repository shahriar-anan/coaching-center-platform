package com.coachingcenter.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;

import com.coachingcenter.api.MutableClock;
import com.coachingcenter.api.exams.FakeLiveExamPaymentGateway;
import com.coachingcenter.api.exams.LiveExamPaymentGateway;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.lms.learn.LearnTestSupport;

import tools.jackson.databind.JsonNode;

/**
 * Phone optional (4 Dec): a student can register without a phone, and is asked for one only when paying (exam, package and
 * course orders), which saves it to the account. Also the video strip falls back to the student code. Against real PostgreSQL,
 * committed, so each test makes its own students, modules, exams and courses.
 */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import({ CapturingEmailConfig.class, PhoneOptionalIT.ClockConfig.class, PhoneOptionalIT.GatewayConfig.class })
class PhoneOptionalIT extends LearnTestSupport {

	private static final Instant TEN_AM = Instant.parse("2026-10-20T04:00:00Z");

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	@Autowired
	private RecordingGateway gateway;

	@BeforeEach
	void setUp() {
		setUpUsers();
		jdbc.update("INSERT INTO admin_profiles (user_id, full_name) VALUES (?, 'Admin')", admin);
		gateway.reset();
	}

	@Test
	void aStudentCanRegisterWithoutAPhoneAndSignInByEmail() throws Exception {
		String email = "phoneless-" + UUID.randomUUID() + "@example.com";
		mockMvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"fullName":"Phoneless Student","email":"%s","password":"password1"}
					""".formatted(email)))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.phoneRequired").value(false))
			.andExpect(jsonPath("$.hasPhone").value(false));
		mockMvc.perform(post("/api/v1/auth/login").header("X-Client-Type", "mobile")
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"identifier":"%s","password":"password1"}
					""".formatted(email)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.accessToken").exists());
		assertThat(jdbc.queryForObject("select phone from users where email = ?", String.class, email)).isNull();
	}

	@Test
	void anExamOrderAsksForAPhoneOnlyWhenTheAccountHasNone() throws Exception {
		UUID phoneless = phonelessStudent("Exam Student");
		String token = tokenOf(phoneless, Role.STUDENT);
		String master = tokenOf(admin, Role.MASTER_ADMIN);
		UUID module = publishPricedModule(master, "Phone module", "900.00");
		UUID exam = publishMcq(master, module, "Phone paper", "150.00", "2026-10-20T12:00:00+06:00");

		asToken(post("/api/v1/live-exam-orders").contentType(MediaType.APPLICATION_JSON)
			.content("{\"examId\":\"" + exam + "\"}"), token)
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.code").value("PHONE_REQUIRED"));

		// The local form of the number is accepted and saved in the +880 form.
		String local = localForm();
		String stored = "+88" + local;
		JsonNode first = body(asToken(post("/api/v1/live-exam-orders").contentType(MediaType.APPLICATION_JSON)
			.content("{\"examId\":\"" + exam + "\",\"phone\":\"" + local + "\"}"), token)
			.andExpect(status().isCreated()));
		assertThat(first.get("redirectUrl").asText()).startsWith("https://gateway.test/");
		assertThat(jdbc.queryForObject("select phone from users where id = ?", String.class, phoneless)).isEqualTo(stored);
		assertThat(gateway.last().phone()).isEqualTo(stored);

		// The phone is now the account's: a second order needs no phone and still reaches the gateway with it.
		UUID second = publishMcq(master, module, "Second paper", "120.00", "2026-10-20T13:00:00+06:00");
		asToken(post("/api/v1/live-exam-orders").contentType(MediaType.APPLICATION_JSON)
			.content("{\"examId\":\"" + second + "\"}"), token)
			.andExpect(status().isCreated());
		assertThat(gateway.last().phone()).isEqualTo(stored);

		// Another account already has the number it types: refused, and nothing is saved.
		UUID owner = phonelessStudent("Owner");
		String taken = "+8801" + digits();
		jdbc.update("update users set phone = ? where id = ?", taken, owner);
		UUID other = phonelessStudent("Other");
		asToken(post("/api/v1/live-exam-orders").contentType(MediaType.APPLICATION_JSON)
			.content("{\"examId\":\"" + exam + "\",\"phone\":\"" + taken + "\"}"), tokenOf(other, Role.STUDENT))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("DUPLICATE_PHONE"));
		assertThat(jdbc.queryForObject("select phone from users where id = ?", String.class, other)).isNull();

		// A number that is not a Bangladeshi mobile number is refused with a validation error.
		asToken(post("/api/v1/live-exam-orders").contentType(MediaType.APPLICATION_JSON)
			.content("{\"examId\":\"" + exam + "\",\"phone\":\"12345\"}"), tokenOf(other, Role.STUDENT))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void aCourseOrderAsksForAPhoneOnlyWhenTheAccountHasNone() throws Exception {
		UUID phoneless = phonelessStudent("Course Student");
		String token = tokenOf(phoneless, Role.STUDENT);
		UUID course = publish(draft("Phone course " + UUID.randomUUID(), BigDecimal.valueOf(900),
				List.of(item(LmsItemKind.CLASS, false, null, "dQw4w9WgXcQ", 10))));

		asToken(post("/api/v1/lms/orders").contentType(MediaType.APPLICATION_JSON)
			.content("{\"courseId\":\"" + course + "\",\"purpose\":\"FULL\"}"), token)
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.code").value("PHONE_REQUIRED"));

		String local = localForm();
		JsonNode started = body(asToken(post("/api/v1/lms/orders").contentType(MediaType.APPLICATION_JSON)
			.content("{\"courseId\":\"" + course + "\",\"purpose\":\"FULL\",\"phone\":\"" + local + "\"}"), token)
			.andExpect(status().isCreated()));
		assertThat(started.get("tranId").asText()).isNotBlank();
		assertThat(jdbc.queryForObject("select phone from users where id = ?", String.class, phoneless)).isEqualTo("+88" + local);
		assertThat(gateway.last().phone()).isEqualTo("+88" + local);
	}

	@Test
	void theVideoStripShowsTheStudentCodeWhenThereIsNoPhone() throws Exception {
		UUID phoneless = phonelessStudent("Watermark Student");
		LmsItemDraft classItem = item(LmsItemKind.CLASS, false, null, "dQw4w9WgXcQ", 10);
		UUID course = publish(draft("Watermark " + UUID.randomUUID(), BigDecimal.valueOf(500), List.of(classItem)));
		// A paid-in-full enrolment: the same rows the learn tests make, written here because their helper is package-private.
		UUID enrolment = LmsTestData.enrolment(jdbc, course, phoneless, admin, BigDecimal.valueOf(500),
				List.of(new LmsTestData.Part(BigDecimal.valueOf(500), LocalDate.now(DHAKA).minusDays(5))));
		LmsTestData.payment(jdbc, enrolment, BigDecimal.valueOf(500), LocalDate.now(DHAKA), false, admin);

		JsonNode play = body(asToken(get("/api/v1/me/lms/items/" + classItem.id() + "/play"), tokenOf(phoneless, Role.STUDENT))
			.andExpect(status().isOk()));
		assertThat(play.get("watermark").get("phone").asText()).isEqualTo(studentCode(phoneless));
	}

	/** A student with no phone and a student profile, so the video strip has a code to show. */
	private UUID phonelessStudent(String name) {
		UUID id = LmsTestData.user(jdbc, "STUDENT");
		jdbc.update("update users set phone = null where id = ?", id);
		jdbc.update("INSERT INTO student_profiles (user_id, full_name, student_code) VALUES (?, ?, ?)", id, name,
				studentCode(id));
		return id;
	}

	private static String studentCode(UUID id) {
		return "SC" + id.toString().substring(0, 8);
	}

	/** A Bangladeshi mobile number in the local form (11 digits starting 01), never used before. */
	private static String localForm() {
		return "01" + digits();
	}

	private static String digits() {
		return String.valueOf(java.util.concurrent.ThreadLocalRandom.current().nextLong(100000000L, 999999999L));
	}

	private UUID publishPricedModule(String token, String title, String price) throws Exception {
		UUID module = createModule(token, title, price);
		publishModule(token, module);
		return module;
	}

	private UUID createModule(String token, String title, String price) throws Exception {
		UUID category = createCategory(token, title);
		var created = mockMvc.perform(post("/api/v1/live-exam-modules").header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"categoryId":"%s","titleEn":"%s","titleBn":"মডিউল","descriptionEn":"d","descriptionBn":"বি","price":%s}
					""".formatted(category, title, price)))
			.andExpect(status().isCreated())
			.andReturn();
		return UUID.fromString(json.readTree(created.getResponse().getContentAsString()).get("id").asText());
	}

	private void publishModule(String token, UUID module) throws Exception {
		mockMvc.perform(post("/api/v1/live-exam-modules/" + module + "/final-save").header("Authorization", "Bearer " + token))
			.andExpect(status().isOk());
		mockMvc.perform(post("/api/v1/live-exam-modules/" + module + "/publish")
			.header("Authorization", "Bearer " + bootstrapMasterToken(mockMvc)))
			.andExpect(status().isOk());
	}

	private UUID publishMcq(String token, UUID module, String title, String price, String liveAt) throws Exception {
		UUID exam = createExam(token, module, title, liveAt, price);
		addQuestion(token, exam);
		mockMvc.perform(post("/api/v1/live-exams/" + exam + "/final-save").header("Authorization", "Bearer " + token))
			.andExpect(status().isOk());
		mockMvc.perform(post("/api/v1/live-exams/" + exam + "/publish").header("Authorization", "Bearer " + token))
			.andExpect(status().isOk());
		return exam;
	}

	private UUID createCategory(String token, String title) throws Exception {
		var result = mockMvc.perform(post("/api/v1/live-exam-categories").header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"titleEn":"%s","titleBn":"বিভাগ"}
					""".formatted(title)))
			.andExpect(status().isCreated())
			.andReturn();
		return UUID.fromString(json.readTree(result.getResponse().getContentAsString()).get("id").asText());
	}

	private UUID createExam(String token, UUID moduleId, String title, String liveAt, String price) throws Exception {
		var result = mockMvc
			.perform(post("/api/v1/live-exam-modules/" + moduleId + "/exams").header("Authorization", "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{
						  "examType":"MCQ",
						  "paperLanguage":"BN",
						  "titleEn":"%s",
						  "titleBn":"পরীক্ষা",
						  "descriptionEn":"English description",
						  "descriptionBn":"বাংলা বিবরণ",
						  "rulesEn":"English rules",
						  "rulesBn":"বাংলা নিয়ম",
						  "durationMinutes":40,
						  "liveAt":"%s",
						  "passPercent":50,
						  "price":%s
						}
						""".formatted(title, liveAt, price)))
			.andExpect(status().isCreated())
			.andReturn();
		return UUID.fromString(json.readTree(result.getResponse().getContentAsString()).get("id").asText());
	}

	private void addQuestion(String token, UUID examId) throws Exception {
		mockMvc.perform(post("/api/v1/live-exams/" + examId + "/questions").header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"stem":"Stem","marks":1,"options":[{"text":"Yes","correct":true},{"text":"No","correct":false}]}
					"""))
			.andExpect(status().isCreated());
	}

	@TestConfiguration
	static class ClockConfig {

		@Bean
		@Primary
		MutableClock mutableClock() {
			return new MutableClock(TEN_AM);
		}

	}

	@TestConfiguration
	static class GatewayConfig {

		@Bean
		@Primary
		RecordingGateway recordingGateway() {
			return new RecordingGateway();
		}

	}

	/** The fake gateway, which also keeps each checkout, so a test can see the phone the gateway was given. */
	static class RecordingGateway extends FakeLiveExamPaymentGateway {

		private final List<LiveExamPaymentGateway.Checkout> checkouts = new CopyOnWriteArrayList<>();

		@Override
		public LiveExamPaymentGateway.Started start(LiveExamPaymentGateway.Checkout checkout) {
			checkouts.add(checkout);
			return super.start(checkout);
		}

		LiveExamPaymentGateway.Checkout last() {
			return checkouts.get(checkouts.size() - 1);
		}

	}

}
