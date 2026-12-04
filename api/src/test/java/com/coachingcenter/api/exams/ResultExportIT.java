package com.coachingcenter.api.exams;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.coachingcenter.api.MutableClock;
import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.PDPageContentStream.AppendMode;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * The admin result lists (live, retaken, passed, failed) as JSON, CSV and PDF. Fixtures follow {@link LeaderboardCsvIT}.
 * Master Admin and System Admin only; each file download is audited.
 * Paper and window follow {@link LeaderboardPositionIT}: three questions worth 2, 4 and 4 marks (10 in all), the window 06:00 to
 * 06:40.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({ CapturingEmailConfig.class, ResultExportIT.ClockConfig.class })
class ResultExportIT extends PostgresIntegrationTest {

	private static final Instant TEN_AM = Instant.parse("2026-10-20T04:00:00Z");

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private ObjectMapper json;

	@Autowired
	private MutableClock clock;

	@BeforeEach
	void setClock() {
		clock.set(TEN_AM);
	}

	@Test
	void theLiveViewHasEveryLiveParticipantRankedWithAPassOrFailTag() throws Exception {
		Paper paper = paper("Export live");
		name(paper.students().get(0), "Asha");
		name(paper.students().get(1), "Bilal");
		name(paper.students().get(2), "Chandra");
		live(paper, token(paper.students().get(0)), "2026-10-20T06:05:00Z", "2026-10-20T06:10:00Z", paper.q1(), paper.q2(), paper.q3());
		live(paper, token(paper.students().get(1)), "2026-10-20T06:06:00Z", "2026-10-20T06:12:00Z", paper.q1(), paper.q2());
		live(paper, token(paper.students().get(2)), "2026-10-20T06:07:00Z", "2026-10-20T06:20:00Z", paper.q1());
		clock.set(Instant.parse("2026-10-20T06:50:00Z"));

		JsonNode rows = view(paper.exam(), paper.master(), "live").get("rows");
		assertThat(rows).hasSize(3);
		assertThat(rows.get(0).get("name").asText()).isEqualTo("Asha");
		assertThat(rows.get(0).get("rank").asInt()).isEqualTo(1);
		assertThat(rows.get(0).get("tag").asText()).isEqualTo("PASS");
		assertThat(rows.get(1).get("name").asText()).isEqualTo("Bilal");
		assertThat(rows.get(1).get("rank").asInt()).isEqualTo(2);
		assertThat(rows.get(1).get("tag").asText()).isEqualTo("PASS");
		assertThat(rows.get(2).get("name").asText()).isEqualTo("Chandra");
		assertThat(rows.get(2).get("rank").asInt()).isEqualTo(3);
		assertThat(rows.get(2).get("tag").asText()).isEqualTo("FAIL");
		assertThat(new BigDecimal(rows.get(2).get("score").asText())).isEqualByComparingTo("2");
	}

	@Test
	void thePassedAndFailedViewsAreUnrankedAndSplitTheLiveAttempts() throws Exception {
		Paper paper = paper("Export split");
		name(paper.students().get(0), "Asha");
		name(paper.students().get(1), "Bilal");
		live(paper, token(paper.students().get(0)), "2026-10-20T06:05:00Z", "2026-10-20T06:10:00Z", paper.q1(), paper.q2(), paper.q3());
		live(paper, token(paper.students().get(1)), "2026-10-20T06:06:00Z", "2026-10-20T06:12:00Z", paper.q1());
		clock.set(Instant.parse("2026-10-20T06:50:00Z"));

		JsonNode passed = view(paper.exam(), paper.master(), "passed").get("rows");
		assertThat(passed).hasSize(1);
		assertThat(passed.get(0).get("name").asText()).isEqualTo("Asha");
		assertThat(passed.get(0).hasNonNull("rank")).isFalse();

		JsonNode failed = view(paper.exam(), paper.master(), "failed").get("rows");
		assertThat(failed).hasSize(1);
		assertThat(failed.get(0).get("name").asText()).isEqualTo("Bilal");
		assertThat(failed.get(0).hasNonNull("rank")).isFalse();
	}

	@Test
	void anExamWithNoAttemptsGivesAnEmptyViewAndAFileWithTheNoResultsLine() throws Exception {
		Paper paper = paper("Export empty");
		clock.set(Instant.parse("2026-10-20T06:50:00Z"));
		assertThat(view(paper.exam(), paper.master(), "retaken").get("rows")).isEmpty();
		String body = text(file(paper.exam(), paper.master(), "csv", "retaken"));
		assertThat(body).startsWith("\uFEFFExam,");
		assertThat(body).contains("No results yet");
	}

	@Test
	void theCsvAndPdfDownloadsAreAuditedWithTheirViewAndFormat() throws Exception {
		Paper paper = paper("Export files");
		name(paper.students().get(0), "Dilara");
		live(paper, token(paper.students().get(0)), "2026-10-20T06:05:00Z", "2026-10-20T06:10:00Z", paper.q1(), paper.q2());
		clock.set(Instant.parse("2026-10-20T06:50:00Z"));

		int before = audited(paper.exam());
		MvcResult csv = file(paper.exam(), paper.master(), "csv", "live");
		assertThat(csv.getResponse().getContentType()).startsWith("text/csv");
		assertThat(csv.getResponse().getHeader("Content-Disposition")).startsWith("attachment; filename=\"live-");
		String body = text(csv);
		assertThat(body).startsWith("\uFEFFExam,");
		assertThat(body).contains("\r\nView,Live board\r\n");
		assertThat(body).contains("\r\nRank,Name,Student code,Attempt,Attempt no,Status,Result,Score,Full marks,Percent,Submitted at\r\n");
		assertThat(body).contains("\r\n1,Dilara,");

		MvcResult pdf = file(paper.exam(), paper.master(), "pdf", "live");
		assertThat(pdf.getResponse().getContentType()).isEqualTo("application/pdf");
		assertThat(new String(pdf.getResponse().getContentAsByteArray(), 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");

		assertThat(audited(paper.exam())).isEqualTo(before + 2);
		Integer withFormat = new JdbcTemplate(dataSource).queryForObject("""
				select count(*) from audit_log
				where action = 'LIVE_EXAM_LEADERBOARD_EXPORTED' and entity_id = ? and metadata ->> 'format' = 'pdf'
				""", Integer.class, paper.exam());
		assertThat(withFormat).isEqualTo(1);
	}

	@Test
	void instructorsStudentsAndAnonymousVisitorsGetNoExport() throws Exception {
		Paper paper = paper("Export refused");
		String student = token(paper.students().get(0));
		String instructor = token(seed("INSTRUCTOR"));
		clock.set(Instant.parse("2026-10-20T06:50:00Z"));
		int before = audited(paper.exam());
		for (String token : List.of(instructor, student)) {
			mockMvc.perform(get("/api/v1/live-exams/" + paper.exam() + "/results-export?view=live").header("Authorization", "Bearer " + token))
				.andExpect(status().isForbidden());
			mockMvc.perform(get("/api/v1/live-exams/" + paper.exam() + "/results-export.pdf?view=live").header("Authorization", "Bearer " + token))
				.andExpect(status().isForbidden());
		}
		mockMvc.perform(get("/api/v1/live-exams/" + paper.exam() + "/results-export.csv?view=live")).andExpect(status().isUnauthorized());
		assertThat(audited(paper.exam())).isEqualTo(before);
	}

	@Test
	void anUnknownViewIsRefusedAndAnUnknownExamIsNotFound() throws Exception {
		Paper paper = paper("Export bad input");
		clock.set(Instant.parse("2026-10-20T06:50:00Z"));
		mockMvc.perform(get("/api/v1/live-exams/" + paper.exam() + "/results-export?view=everything")
			.header("Authorization", "Bearer " + paper.master())).andExpect(status().isBadRequest());
		mockMvc.perform(get("/api/v1/live-exams/" + UUID.randomUUID() + "/results-export?view=live")
			.header("Authorization", "Bearer " + paper.master())).andExpect(status().isNotFound());
	}

	private JsonNode view(UUID exam, String token, String view) throws Exception {
		return json.readTree(mockMvc.perform(get("/api/v1/live-exams/" + exam + "/results-export?view=" + view)
			.header("Authorization", "Bearer " + token))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString());
	}

	private MvcResult file(UUID exam, String token, String format, String view) throws Exception {
		return mockMvc.perform(get("/api/v1/live-exams/" + exam + "/results-export." + format + "?view=" + view)
			.header("Authorization", "Bearer " + token))
			.andExpect(status().isOk())
			.andReturn();
	}

	private MvcResult download(UUID exam, String token) throws Exception {
		return mockMvc.perform(get("/api/v1/live-exams/" + exam + "/leaderboard.csv").header("Authorization", "Bearer " + token))
			.andExpect(status().isOk())
			.andReturn();
	}

	private static String text(MvcResult result) throws Exception {
		return new String(result.getResponse().getContentAsByteArray(), StandardCharsets.UTF_8);
	}

	private int audited(UUID exam) {
		Integer count = new JdbcTemplate(dataSource).queryForObject("""
				select count(*) from audit_log
				where action = 'LIVE_EXAM_LEADERBOARD_EXPORTED' and entity_type = 'LIVE_EXAM' and entity_id = ?
				""", Integer.class, exam);
		return count == null ? 0 : count;
	}

	private void name(UUID userId, String fullName) {
		new JdbcTemplate(dataSource).update("update student_profiles set full_name = ? where user_id = ?", fullName, userId);
	}

	/** One exam: three questions worth 2, 4 and 4 marks, each with a correct option and a wrong one; the window is 06:00 to 06:40. */
	private record Paper(UUID exam, UUID q1, UUID q2, UUID q3, List<UUID> students, List<UUID> correct, String master) {
	}

	private Paper paper(String title) throws Exception {
		String staff = token(seed("SYSTEM_ADMIN"));
		String master = token(seed("MASTER_ADMIN"));
		UUID module = publishModule(staff, title);
		MvcResult created = mockMvc
			.perform(post("/api/v1/live-exam-modules/" + module + "/exams").header("Authorization", "Bearer " + staff)
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{
						  "examType":"MCQ","paperLanguage":"BN","titleEn":"%s quiz","titleBn":"কুইজ",
						  "descriptionEn":"d","descriptionBn":"বি","rulesEn":"English rules","rulesBn":"নিয়ম",
						  "liveAt":"2026-10-20T12:00:00+06:00","durationMinutes":40,"passPercent":50
						}
						""".formatted(title)))
			.andExpect(status().isCreated())
			.andReturn();
		UUID exam = UUID.fromString(json.readTree(created.getResponse().getContentAsString()).get("id").asText());
		List<UUID> questions = new ArrayList<>();
		List<UUID> correct = new ArrayList<>();
		int[] marks = { 2, 4, 4 };
		for (int index = 0; index < marks.length; index++) {
			MvcResult added = mockMvc.perform(post("/api/v1/live-exams/" + exam + "/questions")
				.header("Authorization", "Bearer " + staff)
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{"stem":"Q%d","marks":%d,"explanation":"Because","options":[{"text":"Right","correct":true},{"text":"Wrong","correct":false}]}
						""".formatted(index + 1, marks[index])))
				.andExpect(status().isCreated())
				.andReturn();
			JsonNode body = json.readTree(added.getResponse().getContentAsString());
			questions.add(UUID.fromString(body.get("id").asText()));
			for (JsonNode option : body.get("options")) {
				if (option.get("correct").asBoolean()) {
					correct.add(UUID.fromString(option.get("id").asText()));
				}
			}
		}
		mockMvc.perform(post("/api/v1/live-exams/" + exam + "/final-save").header("Authorization", "Bearer " + staff))
			.andExpect(status().isOk());
		mockMvc.perform(post("/api/v1/live-exams/" + exam + "/publish").header("Authorization", "Bearer " + master))
			.andExpect(status().isOk());
		List<UUID> students = new ArrayList<>();
		for (int index = 0; index < 5; index++) {
			UUID student = seed("STUDENT");
			mockMvc.perform(post("/api/v1/live-exam-modules/" + module + "/roster").header("Authorization", "Bearer " + master)
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{"studentId":"%s"}
						""".formatted(student)))
				.andExpect(status().isCreated());
			students.add(student);
		}
		return new Paper(exam, questions.get(0), questions.get(1), questions.get(2), students, correct, master);
	}

	/** A written exam with a single paper of 10 marks; the window is 06:00 to 06:40. */
	private UUID writtenExam(String staff, String master, UUID module) throws Exception {
		MvcResult created = mockMvc
			.perform(post("/api/v1/live-exam-modules/" + module + "/exams").header("Authorization", "Bearer " + staff)
				.contentType(MediaType.APPLICATION_JSON)
				.content("""
						{
						  "examType":"WRITTEN","paperLanguage":"BN","titleEn":"Noon paper","titleBn":"খাতা",
						  "descriptionEn":"d","descriptionBn":"বি","rulesEn":"English rules","rulesBn":"নিয়ম",
						  "liveAt":"2026-10-20T12:00:00+06:00","durationMinutes":40,"passPercent":50,"maximum":10
						}
						"""))
			.andExpect(status().isCreated())
			.andReturn();
		UUID exam = UUID.fromString(json.readTree(created.getResponse().getContentAsString()).get("id").asText());
		mockMvc.perform(multipart("/api/v1/live-exams/" + exam + "/question-pdf")
			.file(new MockMultipartFile("file", "paper.pdf", "application/pdf", tinyPdf()))
			.header("Authorization", "Bearer " + staff))
			.andExpect(status().isOk());
		mockMvc.perform(post("/api/v1/live-exams/" + exam + "/final-save").header("Authorization", "Bearer " + staff))
			.andExpect(status().isOk());
		mockMvc.perform(post("/api/v1/live-exams/" + exam + "/publish").header("Authorization", "Bearer " + master))
			.andExpect(status().isOk());
		return exam;
	}

	/** Sits a paper, answers the given questions correctly, and submits at {@code submitAt}. */
	private void live(Paper paper, String token, String startAt, String submitAt, UUID... answered) throws Exception {
		clock.set(Instant.parse(startAt));
		mockMvc.perform(post("/api/v1/live-exams/" + paper.exam() + "/take").header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isOk());
		// One save with every answer: a bulk save replaces the whole selection, so saving one question at a time keeps only the last.
		save(paper, token, answered);
		clock.set(Instant.parse(submitAt));
		mockMvc.perform(post("/api/v1/live-exams/" + paper.exam() + "/submit").header("Authorization", "Bearer " + token))
			.andExpect(status().isOk());
	}

	private void save(Paper paper, String token, UUID... questions) throws Exception {
		List<String> items = new ArrayList<>();
		for (UUID question : questions) {
			items.add("{\"questionId\":\"%s\",\"optionIds\":[\"%s\"]}".formatted(question, correctOption(paper, question)));
		}
		mockMvc.perform(put("/api/v1/live-exams/" + paper.exam() + "/answers").header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"answers\":[" + String.join(",", items) + "]}"))
			.andExpect(status().isNoContent());
	}

	private static UUID correctOption(Paper paper, UUID question) {
		int index = List.of(paper.q1(), paper.q2(), paper.q3()).indexOf(question);
		return paper.correct().get(index);
	}

	private UUID publishModule(String token, String title) throws Exception {
		MvcResult category = mockMvc.perform(post("/api/v1/live-exam-categories").header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"titleEn":"%s cat","titleBn":"বিভাগ"}
					""".formatted(title)))
			.andExpect(status().isCreated())
			.andReturn();
		UUID categoryId = UUID.fromString(json.readTree(category.getResponse().getContentAsString()).get("id").asText());
		MvcResult created = mockMvc.perform(post("/api/v1/live-exam-modules").header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"categoryId":"%s","titleEn":"%s","titleBn":"মডিউল","descriptionEn":"d","descriptionBn":"বি"}
					""".formatted(categoryId, title)))
			.andExpect(status().isCreated())
			.andReturn();
		UUID module = UUID.fromString(json.readTree(created.getResponse().getContentAsString()).get("id").asText());
		mockMvc.perform(post("/api/v1/live-exam-modules/" + module + "/final-save").header("Authorization", "Bearer " + token))
			.andExpect(status().isOk());
		mockMvc.perform(post("/api/v1/live-exam-modules/" + module + "/publish").header("Authorization", "Bearer " + bootstrapMasterToken(mockMvc)))
			.andExpect(status().isOk());
		return module;
	}

	private UUID seed(String role) {
		UUID id = UUID.randomUUID();
		new JdbcTemplate(dataSource).update("""
				INSERT INTO users (id, phone, email, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, 'ACTIVE', now(), now())
				""", id, uniquePhone(), uniqueEmail(), passwords.encode("password1"), role);
		if ("STUDENT".equals(role)) {
			new JdbcTemplate(dataSource).update(
					"INSERT INTO student_profiles (user_id, full_name, student_code) VALUES (?, 'Seed', ?)", id,
					"S" + id.toString().substring(0, 8));
		}
		else {
			new JdbcTemplate(dataSource).update("INSERT INTO admin_profiles (user_id, full_name) VALUES (?, 'Admin')", id);
		}
		return id;
	}

	private String token(UUID userId) throws Exception {
		String phone = new JdbcTemplate(dataSource).queryForObject("select phone from users where id = ?", String.class,
				userId);
		MvcResult result = mockMvc.perform(post("/api/v1/auth/login").header("X-Client-Type", "mobile")
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"identifier":"%s","password":"password1"}
					""".formatted(phone)))
			.andExpect(status().isOk())
			.andReturn();
		String body = result.getResponse().getContentAsString();
		String marker = "\"accessToken\":\"";
		int start = body.indexOf(marker) + marker.length();
		return body.substring(start, body.indexOf('"', start));
	}

	private static byte[] tinyPdf() {
		return "%PDF-1.1\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);
	}

	private static byte[] compressiblePdf() throws Exception {
		try (PDDocument document = new PDDocument(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
			PDPage page = new PDPage();
			document.addPage(page);
			try (PDPageContentStream stream = new PDPageContentStream(document, page, AppendMode.OVERWRITE, false)) {
				stream.beginText();
				stream.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
				stream.newLineAtOffset(40, 700);
				stream.showText("A".repeat(400));
				stream.endText();
			}
			document.save(output);
			return output.toByteArray();
		}
	}

	private static String uniquePhone() {
		int suffix = java.util.concurrent.ThreadLocalRandom.current().nextInt(100000000, 999999999);
		return "+8801" + suffix;
	}

	private static String uniqueEmail() {
		return "result-export-" + UUID.randomUUID() + "@example.com";
	}

	@TestConfiguration
	static class ClockConfig {

		@Bean
		@Primary
		MutableClock mutableClock() {
			return new MutableClock(TEN_AM);
		}

	}

}
