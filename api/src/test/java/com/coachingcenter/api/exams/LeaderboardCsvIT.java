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
 * The leaderboard CSV (Part 3). Master Admin and System Admin get the rows the staff page shows, as UTF-8 with a byte order
 * mark, and each download is audited. Instructors, students and anonymous visitors are refused. Paper and window follow
 * {@link LeaderboardPositionIT}: three questions worth 2, 4 and 4 marks (10 in all), the window 06:00 to 06:40.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({ CapturingEmailConfig.class, LeaderboardCsvIT.ClockConfig.class })
class LeaderboardCsvIT extends PostgresIntegrationTest {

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
	void masterAdminAndSystemAdminGetTheBoardAsCsvAndEachDownloadIsAudited() throws Exception {
		Paper paper = paper("Csv board");
		name(paper.students().get(0), "Asha");
		name(paper.students().get(1), "Bilal");
		live(paper, token(paper.students().get(0)), "2026-10-20T06:05:00Z", "2026-10-20T06:10:00Z", paper.q1(), paper.q2(),
				paper.q3());
		live(paper, token(paper.students().get(1)), "2026-10-20T06:06:00Z", "2026-10-20T06:12:00Z", paper.q1(), paper.q2());
		clock.set(Instant.parse("2026-10-20T06:50:00Z"));

		int before = audited(paper.exam());
		String system = token(seed("SYSTEM_ADMIN"));
		for (String token : List.of(paper.master(), system)) {
			MvcResult result = download(paper.exam(), token);
			assertThat(result.getResponse().getContentType()).startsWith("text/csv");
			assertThat(result.getResponse().getHeader("Content-Disposition"))
				.isEqualTo("attachment; filename=\"leaderboard-csv-board-quiz-2026-10-20.csv\"");

			String body = text(result);
			assertThat(body).startsWith("﻿Exam,Csv board quiz\r\n");
			assertThat(body).contains("\r\nType,MCQ\r\n");
			List<String> lines = List.of(body.substring(1).split("\r\n"));
			int header = lines.indexOf("Rank,Name,Score,Full marks,Percent");
			assertThat(header).isPositive();
			List<String> rows = lines.subList(header + 1, lines.size());
			assertThat(rows).hasSize(2);

			String[] first = rows.get(0).split(",");
			assertThat(first[0]).isEqualTo("1");
			assertThat(first[1]).isEqualTo("Asha");
			assertThat(new BigDecimal(first[2])).isEqualByComparingTo("10");
			assertThat(first[3]).isEqualTo("10");
			assertThat(new BigDecimal(first[4])).isEqualByComparingTo("100");

			String[] second = rows.get(1).split(",");
			assertThat(second[0]).isEqualTo("2");
			assertThat(second[1]).isEqualTo("Bilal");
			assertThat(new BigDecimal(second[2])).isEqualByComparingTo("6");
		}
		assertThat(audited(paper.exam())).isEqualTo(before + 2);
	}

	@Test
	void aWrittenBoardIsDownloadedWithItsTypeAndItsReleasedRow() throws Exception {
		String staff = token(seed("SYSTEM_ADMIN"));
		String master = token(seed("MASTER_ADMIN"));
		UUID module = publishModule(staff, "Csv written");
		UUID exam = writtenExam(staff, master, module);
		UUID studentId = seed("STUDENT");
		name(studentId, "Chaya");
		mockMvc.perform(post("/api/v1/live-exam-modules/" + module + "/roster").header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"studentId":"%s"}
					""".formatted(studentId)))
			.andExpect(status().isCreated());
		String student = token(studentId);
		clock.set(Instant.parse("2026-10-20T06:10:00Z"));
		mockMvc.perform(post("/api/v1/live-exams/" + exam + "/take").header("Authorization", "Bearer " + student)
			.contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isOk());
		mockMvc.perform(multipart("/api/v1/live-exams/" + exam + "/answer-pdf")
			.file(new MockMultipartFile("file", "answer.pdf", "application/pdf", compressiblePdf()))
			.header("Authorization", "Bearer " + student))
			.andExpect(status().isNoContent());

		clock.set(Instant.parse("2026-10-20T06:55:00Z"));
		UUID participant = new JdbcTemplate(dataSource).queryForObject(
				"select id from live_exam_participants where exam_id = ? and student_id = ?", UUID.class, exam, studentId);
		mockMvc.perform(multipart("/api/v1/live-exam-participants/" + participant + "/evaluation")
			.file(new MockMultipartFile("file", "mark.pdf", "application/pdf", compressiblePdf()))
			.param("marks", "6")
			.header("Authorization", "Bearer " + master))
			.andExpect(status().isOk());
		mockMvc.perform(post("/api/v1/live-exam-participants/" + participant + "/publish").header("Authorization", "Bearer " + master))
			.andExpect(status().isOk());

		MvcResult result = download(exam, master);
		assertThat(result.getResponse().getHeader("Content-Disposition"))
			.isEqualTo("attachment; filename=\"leaderboard-noon-paper-2026-10-20.csv\"");
		String body = text(result);
		assertThat(body).contains("\r\nType,Written\r\n");
		String row = List.of(body.split("\r\n")).stream().filter(line -> line.startsWith("1,Chaya,")).findFirst().orElseThrow();
		String[] cells = row.split(",");
		assertThat(new BigDecimal(cells[2])).isEqualByComparingTo("6");
		assertThat(cells[3]).isEqualTo("10");
		assertThat(new BigDecimal(cells[4])).isEqualByComparingTo("60");
	}

	@Test
	void instructorsStudentsAndAnonymousVisitorsGetNoCsvAndNoAuditRow() throws Exception {
		Paper paper = paper("Csv refused");
		String student = token(paper.students().get(0));
		String instructor = token(seed("INSTRUCTOR"));
		clock.set(Instant.parse("2026-10-20T06:50:00Z"));

		int before = audited(paper.exam());
		for (String token : List.of(instructor, student)) {
			mockMvc.perform(get("/api/v1/live-exams/" + paper.exam() + "/leaderboard.csv").header("Authorization", "Bearer " + token))
				.andExpect(status().isForbidden());
		}
		mockMvc.perform(get("/api/v1/live-exams/" + paper.exam() + "/leaderboard.csv")).andExpect(status().isUnauthorized());
		assertThat(audited(paper.exam())).isEqualTo(before);
	}

	@Test
	void aNameStartingWithAFormulaCharacterIsWrittenAsText() throws Exception {
		Paper paper = paper("Csv formula");
		UUID student = paper.students().get(0);
		name(student, "=SUM(1)");
		live(paper, token(student), "2026-10-20T06:05:00Z", "2026-10-20T06:10:00Z", paper.q1(), paper.q2(), paper.q3());
		clock.set(Instant.parse("2026-10-20T06:50:00Z"));

		String body = text(download(paper.exam(), paper.master()));
		assertThat(body).contains("\r\n1,'=SUM(1),");
		assertThat(body).doesNotContain("\r\n1,=SUM(1),");
	}

	/** Staff read the same rows as the page: the CSV rank and score match the board JSON. */
	@Test
	void theRowsMatchTheStaffBoard() throws Exception {
		Paper paper = paper("Csv same rows");
		name(paper.students().get(0), "Dilara");
		live(paper, token(paper.students().get(0)), "2026-10-20T06:05:00Z", "2026-10-20T06:10:00Z", paper.q1(), paper.q2());
		clock.set(Instant.parse("2026-10-20T06:50:00Z"));

		JsonNode page = json.readTree(mockMvc.perform(get("/api/v1/live-exams/" + paper.exam() + "/leaderboard")
			.header("Authorization", "Bearer " + paper.master()))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString());
		assertThat(page.get("rows")).hasSize(1);
		assertThat(page.get("rows").get(0).get("name").asText()).isEqualTo("Dilara");
		assertThat(new BigDecimal(page.get("rows").get(0).get("score").asText())).isEqualByComparingTo("6");

		String body = text(download(paper.exam(), paper.master()));
		assertThat(body).contains("\r\n1,Dilara,");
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
		return "board-csv-" + UUID.randomUUID() + "@example.com";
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
