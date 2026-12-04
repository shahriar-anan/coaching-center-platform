package com.coachingcenter.api.lms.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;

import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsTestData;

import tools.jackson.databind.JsonNode;

/**
 * The catalogue: categories with published counts, cards (published only), filters, and the price with and without a discount. The
 * database is shared by every test, so each test works on its own category and on titles it made, never on a whole-list count.
 */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsCatalogueIT extends LearnTestSupport {

	private UUID exams;

	private UUID empty;

	private String tag;

	@BeforeEach
	void setUp() {
		setUpUsers();
		tag = UUID.randomUUID().toString().substring(0, 8);
		exams = LmsTestData.category(jdbc, "Exams " + tag, "পরীক্ষা");
		empty = LmsTestData.category(jdbc, "Empty " + tag, "খালি");
	}

	@Test
	void categoriesCountPublishedCoursesAndKeepEmptyOnesForComingSoon() throws Exception {
		publish(draft("Math " + tag, "গণিত", "Algebra", "বীজগণিত", BigDecimal.TEN, null, null, exams,
				List.of(item(LmsItemKind.CLASS, true, null, "abc", 20))));
		saved(draft("Draft " + tag, "খসড়া", "x", "x", BigDecimal.TEN, null, null, exams, List.of()), "DRAFT");
		JsonNode categories = body(asStudent(get("/api/v1/lms/categories")));
		JsonNode mine = null;
		JsonNode none = null;
		for (JsonNode category : categories) {
			if (category.get("id").asText().equals(exams.toString())) {
				mine = category;
			}
			if (category.get("id").asText().equals(empty.toString())) {
				none = category;
			}
		}
		assertThat(mine).isNotNull();
		assertThat(mine.get("courseCount").asLong()).isEqualTo(1);
		assertThat(mine.get("branchCourseCount").asLong()).isEqualTo(1);
		assertThat(mine.get("parentId").isNull()).isTrue();
		assertThat(none).isNotNull();
		assertThat(none.get("courseCount").asLong()).isZero();
		assertThat(none.get("branchCourseCount").asLong()).isZero();
	}

	@Test
	void subcategoryCountsGoUpToTheParentBranchAndTheBranchFilterTakesThem() throws Exception {
		UUID law = LmsTestData.category(jdbc, "Law " + tag, "আইন");
		UUID bar = LmsTestData.subcategory(jdbc, law, "Bar " + tag, "বার");
		UUID written = LmsTestData.subcategory(jdbc, bar, "Written " + tag, "লিখিত");
		publish(draft("Own " + tag, "নিজের", "s", "s", BigDecimal.TEN, null, null, law, List.of()));
		publish(draft("Bar course " + tag, "বার কোর্স", "s", "s", BigDecimal.TEN, null, null, bar, List.of()));
		publish(draft("Deep course " + tag, "গভীর কোর্স", "s", "s", BigDecimal.TEN, null, null, written, List.of()));

		JsonNode categories = body(asStudent(get("/api/v1/lms/categories")));
		JsonNode lawRow = null;
		JsonNode barRow = null;
		for (JsonNode category : categories) {
			if (category.get("id").asText().equals(law.toString())) {
				lawRow = category;
			}
			if (category.get("id").asText().equals(bar.toString())) {
				barRow = category;
			}
		}
		assertThat(lawRow.get("courseCount").asLong()).isEqualTo(1);
		assertThat(lawRow.get("branchCourseCount").asLong()).isEqualTo(3);
		assertThat(barRow.get("parentId").asText()).isEqualTo(law.toString());
		assertThat(barRow.get("branchCourseCount").asLong()).isEqualTo(2);

		assertThat(titles(body(asStudent(get("/api/v1/lms/courses").param("category", law.toString()))))).containsExactly("Own " + tag);
		List<String> branch = titles(body(asStudent(get("/api/v1/lms/courses").param("category", law.toString()).param("branch", "true"))));
		assertThat(branch).containsExactlyInAnyOrder("Own " + tag, "Bar course " + tag, "Deep course " + tag);
		assertThat(titles(body(asStudent(get("/api/v1/lms/courses").param("category", bar.toString()).param("branch", "true")))))
				.containsExactlyInAnyOrder("Bar course " + tag, "Deep course " + tag);
		assertThat(body(asStudent(get("/api/v1/lms/courses").param("category", "not-a-category").param("branch", "true")))).isEmpty();
	}

	@Test
	void draftsAreHiddenAndArchivedCoursesAreHiddenFromAVisitorsList() throws Exception {
		publish(draft("Visible " + tag, BigDecimal.ZERO, List.of()));
		saved(draft("Hidden draft " + tag, BigDecimal.ZERO, List.of()), "DRAFT");
		UUID archived = saved(draft("Hidden archived " + tag, BigDecimal.ZERO, List.of()), "ARCHIVED");
		List<String> titles = titles(body(asStudent(get("/api/v1/lms/courses").param("q", tag))));
		assertThat(titles).containsExactly("Visible " + tag);
		asStudent(get("/api/v1/lms/courses/" + archived)).andExpect(status().isNotFound());
	}

	@Test
	void theFiltersMatchTitlesAndSummariesInBothLanguages() throws Exception {
		publish(draft("Physics " + tag, "পদার্থ", "Mechanics", "বলবিদ্যা", BigDecimal.TEN, null, null, exams, List.of()));
		publish(draft("Chemistry " + tag, "রসায়ন", "Organic", "জৈব", BigDecimal.TEN, null, null, null, List.of()));
		assertThat(titles(body(asStudent(get("/api/v1/lms/courses").param("q", tag.toUpperCase()))))).hasSize(2);
		assertThat(titles(body(asStudent(get("/api/v1/lms/courses").param("q", "PHYSICS " + tag))))).containsExactly("Physics " + tag);
		assertThat(titles(body(asStudent(get("/api/v1/lms/courses").param("q", "বলবিদ্যা"))))).contains("Physics " + tag);
		assertThat(body(asStudent(get("/api/v1/lms/courses").param("q", "nothing-matches-" + tag)))).isEmpty();
		JsonNode byCategory = body(asStudent(get("/api/v1/lms/courses").param("category", exams.toString())));
		assertThat(titles(byCategory)).containsExactly("Physics " + tag);
	}

	@Test
	void theDiscountCountsOnlyWhileItIsOn() throws Exception {
		Instant future = Instant.now().plus(10, ChronoUnit.DAYS);
		Instant past = Instant.now().minus(1, ChronoUnit.DAYS);
		UUID on = publish(draft("On sale " + tag, "অফার", "s", "s", new BigDecimal("1000"), 20, future, null, List.of()));
		UUID ended = publish(draft("Ended sale " + tag, "শেষ", "s", "s", new BigDecimal("1000"), 20, past, null, List.of()));
		JsonNode live = body(asStudent(get("/api/v1/lms/courses/" + on)));
		assertThat(live.get("pricing").get("discountPercent").asInt()).isEqualTo(20);
		assertThat(live.get("pricing").get("effectivePrice").decimalValue()).isEqualByComparingTo("800");
		assertThat(live.get("pricing").get("free").asBoolean()).isFalse();
		JsonNode over = body(asStudent(get("/api/v1/lms/courses/" + ended)));
		assertThat(over.get("pricing").get("discountPercent").isNull()).isTrue();
		assertThat(over.get("pricing").get("effectivePrice").decimalValue()).isEqualByComparingTo("1000");
		assertThat(over.get("instalments").asBoolean()).isFalse();
	}

	@Test
	void aCourseWithNoPriceIsFreeAndItsCardCountsItems() throws Exception {
		UUID free = publish(draft("Free " + tag, BigDecimal.ZERO, List.of(
				item(LmsItemKind.CLASS, true, null, "vid-one", 30),
				item(LmsItemKind.CLASS, true, null, "vid-two", 45),
				item(LmsItemKind.EXAM, true, null, null, null),
				item(LmsItemKind.MATERIAL, false, null, null, null))));
		JsonNode card = body(asStudent(get("/api/v1/lms/courses/" + free)));
		assertThat(card.get("pricing").get("free").asBoolean()).isTrue();
		assertThat(card.get("classCount").asInt()).isEqualTo(2);
		assertThat(card.get("examCount").asInt()).isEqualTo(1);
		assertThat(card.get("materialCount").asInt()).isEqualTo(1);
		assertThat(card.get("totalMinutes").asInt()).isEqualTo(75);
		assertThat(card.get("enrolled").asBoolean()).isFalse();
		assertThat(card.get("ratingAverage").isNull()).isTrue();
	}

	private static List<String> titles(JsonNode cards) {
		List<String> out = new ArrayList<>();
		for (JsonNode card : cards) {
			out.add(card.get("titleEn").asText());
		}
		return out;
	}

}
