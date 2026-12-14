package com.coachingcenter.api.shop.engage;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.shop.ShopRestock;
import com.coachingcenter.api.shop.ShopStock;
import com.coachingcenter.api.shop.ShopTestData;

@SpringBootTest
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopRestockIT extends PostgresIntegrationTest {

	@Autowired
	private DataSource dataSource;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private ShopStock stock;

	@Autowired
	private ShopRestock restock;

	private JdbcTemplate jdbc;

	private ShopTestData data;

	@BeforeEach
	void setUp() {
		jdbc = new JdbcTemplate(dataSource);
		data = new ShopTestData(jdbc);
	}

	@Test
	void twoWaitingStudentsGetOneNoticeEachAndASecondCallSendsNothing() {
		UUID book = data.publishedBook("Back soon", 300, 0);
		UUID first = EngageTestSupport.account(jdbc, passwords, "STUDENT");
		UUID second = EngageTestSupport.account(jdbc, passwords, "STUDENT");
		waitFor(first, book);
		waitFor(second, book);

		// The count rises from zero: the stock move calls the restock once its transaction commits.
		stock.move(book, 5, "RECEIVED", null, "Delivery", null);

		assertThat(notices(first, book)).isEqualTo(1);
		assertThat(notices(second, book)).isEqualTo(1);
		assertThat(stillWaiting(book)).isZero();

		restock.bookAvailable(book);

		assertThat(notices(first, book)).isEqualTo(1);
		assertThat(notices(second, book)).isEqualTo(1);
	}

	@Test
	void nobodyIsToldWhileTheBookIsStillOutOfStock() {
		UUID book = data.publishedBook("Still out", 300, 0);
		UUID watcher = EngageTestSupport.account(jdbc, passwords, "STUDENT");
		waitFor(watcher, book);

		restock.bookAvailable(book);

		assertThat(notices(watcher, book)).isZero();
		assertThat(stillWaiting(book)).isEqualTo(1);
	}

	@Test
	void aBookPutBackOnSaleIsToldOnlyOnceAfterItIsBuyableAgain() {
		UUID book = data.publishedBook("Manual", 300, null);
		jdbc.update("update shop_books set manual_in_stock = false where id = ?", book);
		UUID watcher = EngageTestSupport.account(jdbc, passwords, "STUDENT");
		waitFor(watcher, book);

		jdbc.update("update shop_books set manual_in_stock = true where id = ?", book);
		restock.bookAvailable(book);
		restock.bookAvailable(book);

		assertThat(notices(watcher, book)).isEqualTo(1);
		assertThat(stillWaiting(book)).isZero();
	}

	private void waitFor(UUID student, UUID book) {
		jdbc.update("insert into shop_stock_alerts (user_id, book_id, created_at) values (?, ?, now())", student, book);
	}

	private int notices(UUID student, UUID book) {
		Integer count = jdbc.queryForObject("""
				select count(*) from student_notices
				where user_id = ? and kind = 'BOOK_BACK_IN_STOCK' and shop_book_id = ?
				""", Integer.class, student, book);
		return count == null ? 0 : count;
	}

	private int stillWaiting(UUID book) {
		Integer count = jdbc.queryForObject("select count(*) from shop_stock_alerts where book_id = ? and notified_at is null",
				Integer.class, book);
		return count == null ? 0 : count;
	}

}
