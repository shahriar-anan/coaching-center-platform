package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.staff;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;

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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.lms.staff.LmsStaffTestSupport.Staff;

/**
 * The YouTube link check (plan section 8) with a fake oEmbed: every link form, the three refusals, the no-answer case, and who may ask.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({ CapturingEmailConfig.class, LmsYoutubeCheckIT.FakeYoutubeConfig.class })
@TestPropertySource(properties = "app.courses.enabled=true")
class LmsYoutubeCheckIT extends PostgresIntegrationTest {

	private static final String VIDEO = "dQw4w9WgXcQ";

	private static final String PRIVATE = "BBBBBBBBBBB";

	private static final String GONE = "CCCCCCCCCCC";

	private static final String FLAKY = "DDDDDDDDDDD";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private FakeYoutube fake;

	@BeforeEach
	void resetFake() {
		fake.requests.clear();
	}

	private JdbcTemplate jdbc() {
		return new JdbcTemplate(dataSource);
	}

	@Test
	void everyLinkFormIsRecognisedAndChecked() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String[] links = {
				"https://www.youtube.com/watch?v=" + VIDEO + "&t=30s",
				"https://youtu.be/" + VIDEO + "?si=abc",
				"https://www.youtube.com/embed/" + VIDEO,
				"https://www.youtube.com/live/" + VIDEO,
				"https://www.youtube.com/shorts/" + VIDEO,
				"https://m.youtube.com/watch?feature=share&v=" + VIDEO,
		};
		for (String link : links) {
			mockMvc.perform(get("/api/v1/staff/lms/youtube").param("url", link).header("Authorization", system.bearer()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.ok").value(true))
				.andExpect(jsonPath("$.videoId").value(VIDEO))
				.andExpect(jsonPath("$.title").value("A fake title"))
				.andExpect(jsonPath("$.thumbnailUrl").value("https://i.ytimg.com/vi/" + VIDEO + "/hqdefault.jpg"));
		}
		assertThat(fake.requests).hasSize(links.length).allMatch(url -> url.contains(VIDEO));
	}

	@Test
	void aLinkThatIsNotYouTubeIsNotALink() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(get("/api/v1/staff/lms/youtube").param("url", "https://example.com/video").header("Authorization",
				system.bearer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.ok").value(false))
			.andExpect(jsonPath("$.reason").value("NOT_A_LINK"));
		assertThat(fake.requests).isEmpty();
	}

	@Test
	void aMissingVideoIsNotFound() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(get("/api/v1/staff/lms/youtube").param("url", "https://youtu.be/" + GONE).header("Authorization",
				system.bearer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.ok").value(false))
			.andExpect(jsonPath("$.videoId").value(GONE))
			.andExpect(jsonPath("$.reason").value("NOT_FOUND"));
	}

	@Test
	void embeddingSwitchedOffIsEmbedOff() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(get("/api/v1/staff/lms/youtube").param("url", "https://youtu.be/" + PRIVATE).header("Authorization",
				system.bearer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.reason").value("EMBED_OFF"));
	}

	@Test
	void noAnswerFromYoutubeLeavesTheReasonEmpty() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(get("/api/v1/staff/lms/youtube").param("url", "https://youtu.be/" + FLAKY).header("Authorization",
				system.bearer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.ok").value(false))
			.andExpect(jsonPath("$.reason").doesNotExist());
	}

	@Test
	void instructorsCannotCheckLinks() throws Exception {
		Staff instructor = staff(jdbc(), passwords, mockMvc, "INSTRUCTOR");
		mockMvc.perform(get("/api/v1/staff/lms/youtube").param("url", "https://youtu.be/" + VIDEO).header("Authorization",
				instructor.bearer()))
			.andExpect(status().isForbidden());
	}

	/** The fake oEmbed: a video answers 200, the private id 401, the gone id 404, the flaky id gives no answer. */
	static class FakeYoutube implements LmsYoutubeClient {

		final List<String> requests = new ArrayList<>();

		@Override
		public OEmbed oEmbed(String watchUrl) {
			requests.add(watchUrl);
			if (watchUrl.contains("BBBBBBBBBBB")) {
				return new OEmbed(401, null);
			}
			if (watchUrl.contains("CCCCCCCCCCC")) {
				return new OEmbed(404, null);
			}
			if (watchUrl.contains("DDDDDDDDDDD")) {
				return new OEmbed(-1, null);
			}
			return new OEmbed(200, "A fake title");
		}

	}

	@TestConfiguration
	static class FakeYoutubeConfig {

		@Bean
		@Primary
		FakeYoutube fakeYoutube() {
			return new FakeYoutube();
		}

	}

}
