package com.coachingcenter.api.shop.engage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.shop.ShopTestData;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopReviewIT extends PostgresIntegrationTest {

	private static final String[] SETTINGS = { "reviewsEnabled", "reviewsWho", "reviewsModeration", "reviewsText" };

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private PasswordEncoder passwords;

	private JdbcTemplate jdbc;

	private ShopTestData data;

	@BeforeEach
	void setUp() {
		jdbc = new JdbcTemplate(dataSource);
		data = new ShopTestData(jdbc);
	}

	@AfterEach
	void putSettingsBack() {
		for (String field : SETTINGS) {
			EngageTestSupport.resetSetting(jdbc, field);
		}
	}

	@Test
	void visitorSeesOnlyApprovedReviewsAndIsAskedToSignIn() throws Exception {
		UUID book = data.publishedBook("Visitor list", 300, null);
		review(book, student(), 5, "APPROVED");
		review(book, student(), 1, "PENDING");
		review(book, student(), 3, "HIDDEN");

		mockMvc.perform(get("/api/v1/public/shop/books/{id}/reviews", book))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.can").value("SIGN_IN"))
			.andExpect(jsonPath("$.summary.count").value(1))
			.andExpect(jsonPath("$.summary.average").value(5.0))
			.andExpect(jsonPath("$.summary.histogram[4]").value(1))
			.andExpect(jsonPath("$.items", hasSize(1)))
			.andExpect(jsonPath("$.items[0].status").value("APPROVED"))
			.andExpect(jsonPath("$.items[0].mine").value(false))
			.andExpect(jsonPath("$.textAllowed").value(true));
	}

	@Test
	void reviewOfAnUnpublishedBookIsNotFound() throws Exception {
		UUID draft = data.draftBook("Draft review", 300);

		mockMvc.perform(get("/api/v1/public/shop/books/{id}/reviews", draft)).andExpect(status().isNotFound());
	}

	@Test
	void nonBuyerIsToldNotBuyerAndCannotReview() throws Exception {
		UUID book = data.publishedBook("Not bought", 300, null);
		UUID reader = student();
		String token = token(reader);

		mockMvc.perform(get("/api/v1/public/shop/books/{id}/reviews", book).header("Authorization", "Bearer " + token))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.can").value("NOT_BUYER"));
		mockMvc.perform(put("/api/v1/shop/books/{id}/review", book).header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"rating\":4,\"body\":\"Looks good\"}"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("SHOP_REFUSED"))
			.andExpect(jsonPath("$.message").value("shopErrors.reviewNotBuyer"));
	}

	@Test
	void buyerWritesAReviewThatWaitsForApproval() throws Exception {
		UUID book = data.publishedBook("Bought", 300, null);
		UUID buyer = student();
		data.order(buyer, "DELIVERED", "COD", book, 1, 300);
		String token = token(buyer);

		mockMvc.perform(get("/api/v1/public/shop/books/{id}/reviews", book).header("Authorization", "Bearer " + token))
			.andExpect(jsonPath("$.can").value("YES"));
		mockMvc.perform(put("/api/v1/shop/books/{id}/review", book).header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"rating\":4,\"body\":\"Clear print\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("PENDING"))
			.andExpect(jsonPath("$.mine").value(true))
			.andExpect(jsonPath("$.rating").value(4));

		mockMvc.perform(get("/api/v1/public/shop/books/{id}/reviews", book).header("Authorization", "Bearer " + token))
			.andExpect(jsonPath("$.summary.count").value(0))
			.andExpect(jsonPath("$.items", hasSize(1)))
			.andExpect(jsonPath("$.items[0].mine").value(true))
			.andExpect(jsonPath("$.items[0].status").value("PENDING"));
		mockMvc.perform(get("/api/v1/public/shop/books/{id}/reviews", book))
			.andExpect(jsonPath("$.items", hasSize(0)));
	}

	@Test
	void buyerOfASetCanReviewTheBooksInIt() throws Exception {
		UUID book = data.publishedBook("Inside a set", 200, null);
		UUID other = data.publishedBook("Sold alone in the set's order", 150, null);
		UUID buyer = student();
		UUID order = data.order(buyer, "COLLECTED", "PICKUP", other, 1, 150);
		UUID set = EngageTestSupport.set(jdbc, book, other);
		jdbc.update("update shop_order_items set book_id = null, set_id = ? where order_id = ?", set, order);

		mockMvc.perform(put("/api/v1/shop/books/{id}/review", book).header("Authorization", "Bearer " + token(buyer))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"rating\":5}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.body").value(nullValue()));
	}

	@Test
	void replacingAReviewKeepsOneRowAndWaitsAgainForApproval() throws Exception {
		UUID book = data.publishedBook("Replaced", 300, null);
		UUID buyer = student();
		data.order(buyer, "DELIVERED", "COD", book, 1, 300);
		String token = token(buyer);
		review(book, buyer, 2, "APPROVED");

		mockMvc.perform(put("/api/v1/shop/books/{id}/review", book).header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"rating\":5,\"body\":\"Changed my mind\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("PENDING"))
			.andExpect(jsonPath("$.rating").value(5));

		Integer rows = jdbc.queryForObject("select count(*) from shop_reviews where book_id = ? and user_id = ?", Integer.class, book,
				buyer);
		assertThat(rows).isEqualTo(1);
	}

	@Test
	void publishAtOnceShowsTheReviewStraightAway() throws Exception {
		EngageTestSupport.setting(jdbc, "reviewsModeration", "\"PUBLISH_AT_ONCE\"");
		UUID book = data.publishedBook("Straight away", 300, null);
		UUID buyer = student();
		data.order(buyer, "DELIVERED", "COD", book, 1, 300);

		mockMvc.perform(put("/api/v1/shop/books/{id}/review", book).header("Authorization", "Bearer " + token(buyer))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"rating\":3,\"body\":\"Fine\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("APPROVED"));
		mockMvc.perform(get("/api/v1/public/shop/books/{id}/reviews", book))
			.andExpect(jsonPath("$.summary.count").value(1))
			.andExpect(jsonPath("$.items", hasSize(1)));
	}

	@Test
	void signedInModeLetsAnyStudentReview() throws Exception {
		EngageTestSupport.setting(jdbc, "reviewsWho", "\"SIGNED_IN\"");
		UUID book = data.publishedBook("Anyone may review", 300, null);
		UUID reader = student();
		String token = token(reader);

		mockMvc.perform(get("/api/v1/public/shop/books/{id}/reviews", book).header("Authorization", "Bearer " + token))
			.andExpect(jsonPath("$.can").value("YES"));
		mockMvc.perform(put("/api/v1/shop/books/{id}/review", book).header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"rating\":4}"))
			.andExpect(status().isOk());
	}

	@Test
	void reviewsOffSaysOffAndRefuses() throws Exception {
		EngageTestSupport.setting(jdbc, "reviewsEnabled", "false");
		UUID book = data.publishedBook("Switched off", 300, null);
		UUID buyer = student();
		data.order(buyer, "DELIVERED", "COD", book, 1, 300);
		String token = token(buyer);

		mockMvc.perform(get("/api/v1/public/shop/books/{id}/reviews", book).header("Authorization", "Bearer " + token))
			.andExpect(jsonPath("$.can").value("OFF"));
		mockMvc.perform(put("/api/v1/shop/books/{id}/review", book).header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"rating\":4}"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("shopErrors.reviewsOff"));
	}

	@Test
	void starsOnlyRefusesAWrittenReview() throws Exception {
		EngageTestSupport.setting(jdbc, "reviewsText", "false");
		UUID book = data.publishedBook("Stars only", 300, null);
		UUID buyer = student();
		data.order(buyer, "DELIVERED", "COD", book, 1, 300);
		String token = token(buyer);

		mockMvc.perform(put("/api/v1/shop/books/{id}/review", book).header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"rating\":4,\"body\":\"Words\"}"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("shopErrors.reviewTextOff"));
		mockMvc.perform(put("/api/v1/shop/books/{id}/review", book).header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"rating\":4}"))
			.andExpect(status().isOk());
	}

	@Test
	void ratingOutsideOneToFiveIsAFieldError() throws Exception {
		UUID book = data.publishedBook("Bad stars", 300, null);
		UUID buyer = student();
		data.order(buyer, "DELIVERED", "COD", book, 1, 300);

		mockMvc.perform(put("/api/v1/shop/books/{id}/review", book).header("Authorization", "Bearer " + token(buyer))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"rating\":6}"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void deleteOwnRemovesTheReview() throws Exception {
		UUID book = data.publishedBook("Deleted", 300, null);
		UUID buyer = student();
		data.order(buyer, "DELIVERED", "COD", book, 1, 300);
		review(book, buyer, 4, "PENDING");

		mockMvc.perform(delete("/api/v1/shop/books/{id}/review", book).header("Authorization", "Bearer " + token(buyer)))
			.andExpect(status().isNoContent());
		Integer rows = jdbc.queryForObject("select count(*) from shop_reviews where book_id = ?", Integer.class, book);
		assertThat(rows).isZero();
	}

	@Test
	void aHiddenReviewStaysHiddenWhenItsWriterEditsIt() throws Exception {
		EngageTestSupport.setting(jdbc, "reviewsModeration", "\"PUBLISH_AT_ONCE\"");
		UUID book = data.publishedBook("Hidden edit", 300, null);
		UUID buyer = student();
		data.order(buyer, "DELIVERED", "COD", book, 1, 300);
		review(book, buyer, 1, "HIDDEN");

		mockMvc.perform(put("/api/v1/shop/books/{id}/review", book).header("Authorization", "Bearer " + token(buyer))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"rating\":5,\"body\":\"Edited\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("HIDDEN"));
		mockMvc.perform(get("/api/v1/public/shop/books/{id}/reviews", book))
			.andExpect(jsonPath("$.summary.count").value(0));
	}

	@Test
	void deletingOwnHiddenReviewKeepsIt() throws Exception {
		UUID book = data.publishedBook("Hidden delete", 300, null);
		UUID buyer = student();
		data.order(buyer, "DELIVERED", "COD", book, 1, 300);
		review(book, buyer, 1, "HIDDEN");

		mockMvc.perform(delete("/api/v1/shop/books/{id}/review", book).header("Authorization", "Bearer " + token(buyer)))
			.andExpect(status().isNoContent());
		String status = jdbc.queryForObject("select status from shop_reviews where book_id = ? and user_id = ?", String.class, book,
				buyer);
		assertThat(status).isEqualTo("HIDDEN");
	}

	@Test
	void staffModerationApprovesHidesFeaturesAndDeletes() throws Exception {
		UUID book = data.publishedBook("Moderated", 300, null);
		UUID reviewId = review(book, student(), 5, "PENDING");
		UUID master = EngageTestSupport.account(jdbc, passwords, "MASTER_ADMIN");
		UUID system = EngageTestSupport.account(jdbc, passwords, "SYSTEM_ADMIN");
		String masterToken = token(master);
		String systemToken = token(system);

		mockMvc.perform(get("/api/v1/staff/shop/reviews").param("status", "PENDING").param("bookId", book.toString())
			.header("Authorization", "Bearer " + masterToken))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.total").value(1))
			.andExpect(jsonPath("$.items[0].bookId").value(book.toString()));

		mockMvc.perform(post("/api/v1/staff/shop/reviews/{id}/approve", reviewId).header("Authorization", "Bearer " + systemToken))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("APPROVED"));
		mockMvc.perform(post("/api/v1/staff/shop/reviews/{id}/feature", reviewId).header("Authorization", "Bearer " + systemToken)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"featured\":true}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.featured").value(true));
		mockMvc.perform(post("/api/v1/staff/shop/reviews/{id}/hide", reviewId).header("Authorization", "Bearer " + masterToken))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("HIDDEN"));
		mockMvc.perform(delete("/api/v1/staff/shop/reviews/{id}", reviewId).header("Authorization", "Bearer " + systemToken))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
		mockMvc.perform(delete("/api/v1/staff/shop/reviews/{id}", reviewId).header("Authorization", "Bearer " + masterToken))
			.andExpect(status().isNoContent());

		Integer audited = jdbc.queryForObject("""
				select count(*) from audit_log where entity_type = 'SHOP_REVIEW' and entity_id = ?
				  and action in ('SHOP_REVIEW_APPROVED', 'SHOP_REVIEW_FEATURED', 'SHOP_REVIEW_HIDDEN', 'SHOP_REVIEW_DELETED')
				""", Integer.class, reviewId);
		assertThat(audited).isEqualTo(4);
	}

	@Test
	void studentCannotUseTheStaffReviewRoutes() throws Exception {
		mockMvc.perform(get("/api/v1/staff/shop/reviews").header("Authorization", "Bearer " + token(student())))
			.andExpect(status().isForbidden());
	}

	private UUID student() {
		return EngageTestSupport.account(jdbc, passwords, "STUDENT");
	}

	private String token(UUID userId) throws Exception {
		return EngageTestSupport.token(mockMvc, jdbc, userId);
	}

	private UUID review(UUID book, UUID user, int rating, String status) {
		UUID id = UUID.randomUUID();
		jdbc.update("insert into shop_reviews (id, book_id, user_id, rating, body, status) values (?, ?, ?, ?, 'Test review', ?)", id,
				book, user, rating, status);
		return id;
	}

}
