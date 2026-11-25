package com.coachingcenter.api.lms.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;

import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;

import tools.jackson.databind.JsonNode;

/** Progress of a class: ranges merge and each second counts once, done at 80% or by hand, and a locked class takes no reports. */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsProgressIT extends LearnTestSupport {

	/** A ten-minute class: 600 seconds, so 80% is 480. */
	private LmsItemDraft classItem;

	private UUID course;

	@BeforeEach
	void setUp() {
		setUpUsers();
		classItem = item(LmsItemKind.CLASS, false, null, "progress-video", 10);
		course = publish(draft("Progress " + UUID.randomUUID(), BigDecimal.valueOf(500), List.of(classItem)));
		LearnTestData.paidInFull(jdbc, course, student, admin, 500);
	}

	@Test
	void overlappingRangesMergeAndEachSecondCountsOnce() throws Exception {
		JsonNode first = report("{\"ranges\":[[0,100],[50,200]]}");
		assertThat(first.get("watchedPercent").asInt()).isEqualTo(33);
		assertThat(first.get("done").asBoolean()).isFalse();
		JsonNode again = report("{\"ranges\":[[0,100]]}");
		assertThat(again.get("watchedPercent").asInt()).isEqualTo(33);
	}

	@Test
	void reachingEightyPercentMarksTheClassDone() throws Exception {
		JsonNode result = report("{\"ranges\":[[0,480]]}");
		assertThat(result.get("done").asBoolean()).isTrue();
		assertThat(result.get("watchedPercent").asInt()).isEqualTo(80);
	}

	@Test
	void skippingToTheEndDoesNotCount() throws Exception {
		JsonNode result = report("{\"ranges\":[[590,600]]}");
		assertThat(result.get("done").asBoolean()).isFalse();
		assertThat(result.get("watchedPercent").asInt()).isEqualTo(2);
	}

	@Test
	void rangesBeyondTheLengthAreCutToIt() throws Exception {
		JsonNode result = report("{\"ranges\":[[0,99999]]}");
		assertThat(result.get("done").asBoolean()).isTrue();
		assertThat(result.get("watchedPercent").asInt()).isEqualTo(100);
	}

	@Test
	void aManualMarkSetsAndClearsDone() throws Exception {
		JsonNode marked = report("{\"done\":true}");
		assertThat(marked.get("done").asBoolean()).isTrue();
		JsonNode cleared = report("{\"done\":false}");
		assertThat(cleared.get("done").asBoolean()).isFalse();
	}

	@Test
	void aLockedClassTakesNoReport() throws Exception {
		UUID other = LmsTestData.user(jdbc, "STUDENT");
		LearnTestData.locked(jdbc, course, other, admin, 500);
		asToken(post("/api/v1/me/lms/items/" + classItem.id() + "/progress")
			.contentType(MediaType.APPLICATION_JSON).content("{\"ranges\":[[0,100]]}"), tokenOf(other, Role.STUDENT))
			.andExpect(status().isForbidden());
	}

	private JsonNode report(String body) throws Exception {
		return body(asStudent(post("/api/v1/me/lms/items/" + classItem.id() + "/progress")
			.contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk()));
	}

}
