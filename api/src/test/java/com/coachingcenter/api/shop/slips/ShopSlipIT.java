package com.coachingcenter.api.shop.slips;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.lms.learn.LearnTestSupport;
import com.coachingcenter.api.shop.ShopTestData;

/** The courier slips: an offline sale with courier gives one slip; online orders give one each, in the order asked for; refusals. */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopSlipIT extends LearnTestSupport {

	private String masterToken;

	private UUID courier;

	private UUID book;

	@BeforeEach
	void setUp() {
		setUpUsers();
		masterToken = tokenOf(admin, Role.MASTER_ADMIN);
		courier = UUID.randomUUID();
		jdbc.update("insert into shop_couriers (id, name, active, position) values (?, ?, true, 0)", courier, "Courier " + suffix(courier));
		book = new ShopTestData(jdbc).publishedBook("Slip " + suffix(UUID.randomUUID()), 150, 20);
		jdbc.update("update shop_books set weight_grams = 300 where id = ?", book);
	}

	@Test
	void anOfflineSaleWithCourierGivesOneSlipWithBothAddresses() throws Exception {
		UUID sale = offlineSale(true);

		asToken(get("/api/v1/staff/shop/slips").param("sale", sale.toString()), masterToken)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.slips.length()").value(1))
				.andExpect(jsonPath("$.slips[0].code").value(saleCode(sale)))
				.andExpect(jsonPath("$.slips[0].recipient.name").value("Test Buyer"))
				.andExpect(jsonPath("$.slips[0].recipient.district").value("Rajshahi"))
				.andExpect(jsonPath("$.slips[0].recipient.addressLine").value("Road 1"))
				.andExpect(jsonPath("$.slips[0].courierName").value(courierName()))
				.andExpect(jsonPath("$.slips[0].collect").value(450.0))
				.andExpect(jsonPath("$.slips[0].weightGrams").value(900))
				.andExpect(jsonPath("$.slips[0].copies").value(3))
				.andExpect(jsonPath("$.slips[0].lines[0].qty").value(3))
				.andExpect(jsonPath("$.sender.name").exists());
	}

	@Test
	void anOfflineSaleWithoutCourierIsRefused() throws Exception {
		UUID sale = offlineSale(false);

		asToken(get("/api/v1/staff/shop/slips").param("sale", sale.toString()), masterToken)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.message").value("shopErrors.slipNoCourier"));
	}

	@Test
	void threeOnlineOrdersGiveThreeSlipsInTheOrderAsked() throws Exception {
		UUID first = order("PLACED", "COD");
		UUID second = order("CONFIRMED", "ONLINE");
		UUID third = order("PLACED", "COD");

		asToken(get("/api/v1/staff/shop/slips").param("orders", third + "," + first + "," + second), masterToken)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.slips.length()").value(3))
				.andExpect(jsonPath("$.slips[0].code").value(orderCode(third)))
				.andExpect(jsonPath("$.slips[1].code").value(orderCode(first)))
				.andExpect(jsonPath("$.slips[2].code").value(orderCode(second)));
	}

	@Test
	void aCashOnDeliveryDueIsCollectAndAPaidOrderCollectsNothing() throws Exception {
		UUID cod = order("PLACED", "COD");
		UUID paid = order("CONFIRMED", "ONLINE");

		asToken(get("/api/v1/staff/shop/slips").param("orders", cod + "," + paid), masterToken)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.slips[0].collect").value(300.0))
				.andExpect(jsonPath("$.slips[0].recipient.name").value("Test Buyer"))
				.andExpect(jsonPath("$.slips[1].collect").value(0.0));
	}

	@Test
	void fiftyOneOrdersAreTooMany() throws Exception {
		List<String> ids = java.util.stream.IntStream.range(0, 51).mapToObj(i -> UUID.randomUUID().toString()).toList();

		asToken(get("/api/v1/staff/shop/slips").param("orders", String.join(",", ids)), masterToken)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.message").value("shopErrors.slipTooMany"));
	}

	@Test
	void anUnknownOrderIsNotFound() throws Exception {
		asToken(get("/api/v1/staff/shop/slips").param("orders", UUID.randomUUID().toString()), masterToken)
				.andExpect(status().isNotFound());
	}

	@Test
	void choosingBothOrNeitherIsAFieldError() throws Exception {
		UUID sale = offlineSale(true);
		UUID orderId = order("PLACED", "COD");

		asToken(get("/api/v1/staff/shop/slips").param("sale", sale.toString()).param("orders", orderId.toString()), masterToken)
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		asToken(get("/api/v1/staff/shop/slips"), masterToken)
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void aStudentCannotSeeSlips() throws Exception {
		UUID orderId = order("PLACED", "COD");

		asStudent(get("/api/v1/staff/shop/slips").param("orders", orderId.toString()))
				.andExpect(status().isForbidden());
	}

	/** An offline sale of three copies of the book, to Rajshahi, with or without a courier. */
	private UUID offlineSale(boolean withCourier) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into shop_offline_sales (id, sale_no, sale_code, sold_on, payment_method, list_total, total, item_count, created_by,
				    subtotal, sale_discount, ship_by_courier, ship_name, ship_phone, ship_district, ship_area, ship_address, courier_id,
				    collect_amount)
				values (?, nextval('shop_offline_sale_no_seq'), ?, ?, 'CASH', 450, 450, 3, ?, 450, 0, ?, ?, ?, ?, ?, ?, ?, ?)
				""", id, saleCode(id), LocalDate.of(2026, 12, 22), admin, withCourier, withCourier ? "Test Buyer" : null,
				withCourier ? "01700000009" : null, withCourier ? "Rajshahi" : null, withCourier ? "Binodpur" : null,
				withCourier ? "Road 1" : null, withCourier ? courier : null, withCourier ? 450 : null);
		jdbc.update("""
				insert into shop_offline_sale_items (id, sale_id, book_id, title, qty, unit_price, list_price, line_total, position)
				values (?, ?, ?, 'Slip book', 3, 150, 150, 450, 0)
				""", UUID.randomUUID(), id, book);
		return id;
	}

	/** An online order of two copies of the book, placed by the student, with its status and payment kind. */
	private UUID order(String status, String paymentKind) {
		return new ShopTestData(jdbc).order(student, status, paymentKind, book, 2, 150);
	}

	private String orderCode(UUID orderId) {
		return jdbc.queryForObject("select order_code from shop_orders where id = ?", String.class, orderId);
	}

	private String saleCode(UUID saleId) {
		return "OFS-" + suffix(saleId).toUpperCase();
	}

	private String courierName() {
		return "Courier " + suffix(courier);
	}

	private static String suffix(UUID id) {
		return id.toString().substring(0, 8);
	}

}
