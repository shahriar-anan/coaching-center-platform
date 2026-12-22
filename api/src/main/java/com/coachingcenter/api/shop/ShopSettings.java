package com.coachingcenter.api.shop;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.audit.AuditRecorder;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * The bookstore settings. Each field is one {@code site_settings} row, {@code shop.<field>}, holding its value as JSON; a missing
 * row takes the default (contracts section 4). Both admins ({@code SHOP_MONEY}) change them.
 */
@Service
public class ShopSettings {

	private static final String PREFIX = "shop.";

	/** Every setting name, from the record itself: a setting whose default is empty (free delivery from, the homepage section) has no key in the defaults tree. */
	private static final List<String> FIELDS = java.util.Arrays.stream(Values.class.getRecordComponents())
			.map(java.lang.reflect.RecordComponent::getName)
			.toList();

	private final JdbcTemplate jdbc;

	private final ObjectMapper json;

	private final Clock clock;

	private final AuditRecorder audit;

	public ShopSettings(JdbcTemplate jdbc, ObjectMapper json, Clock clock, AuditRecorder audit) {
		this.jdbc = jdbc;
		this.json = json;
		this.clock = clock;
		this.audit = audit;
	}

	public record Values(BigDecimal insideFee, BigDecimal outsideFee, BigDecimal freeFrom, String insideDaysEn, String insideDaysBn,
			String outsideDaysEn, String outsideDaysBn, boolean codEnabled, boolean codAdvance, int codMaxOpen,
			Integer codBlockAfterReturns, boolean pickupEnabled, String pickupAddressEn, String pickupAddressBn, String pickupHoursEn,
			String pickupHoursBn, String orderPrefix, String invoiceFooterEn, String invoiceFooterBn, int lowStockDefault,
			int newDays, int bestCount, boolean studentPriceEnabled, boolean reviewsEnabled, String reviewsWho,
			String reviewsModeration, boolean reviewsText, boolean reviewsOnCards, boolean homepageRow, UUID homepageSectionId,
			String slipSenderName, String slipSenderPhone, String slipSenderAddress, String refundPolicyEn, String refundPolicyBn) {
	}

	public static final Values DEFAULTS = new Values(BigDecimal.valueOf(60), BigDecimal.valueOf(120), null, "1–2 days", "১–২ দিন",
			"2–4 days", "২–৪ দিন", true, true, 2, 2, true, "Binodpur Bazar, Motihar, Rajshahi",
			"বিনোদপুর বাজার, মতিহার, রাজশাহী", "10 AM – 6 PM", "সকাল ১০টা – সন্ধ্যা ৬টা", "BK", "", "", 3, 30, 10, false, true,
			"BUYERS", "APPROVE_FIRST", true, true, false, null, "SYMAM LAW Bookstore", "", "Binodpur Bazar, Motihar, Rajshahi", "", "");

	@Transactional(readOnly = true)
	public Values get() {
		ObjectNode tree = json.valueToTree(DEFAULTS);
		for (String[] row : rows()) {
			String field = row[0].substring(PREFIX.length());
			if (FIELDS.contains(field)) {
				tree.set(field, json.readTree(row[1]));
			}
		}
		return json.treeToValue(tree, Values.class);
	}

	@Transactional
	public Values put(Values input, UUID actorId) {
		Values values = check(input);
		ObjectNode tree = json.valueToTree(values);
		Timestamp now = Timestamp.from(clock.instant());
		// An empty setting is stored as JSON null, so clearing it works (valueToTree leaves empty ones out).
		for (String field : FIELDS) {
			JsonNode value = tree.has(field) ? tree.get(field) : json.nullNode();
			jdbc.update("""
					INSERT INTO site_settings (setting_key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
					ON CONFLICT (setting_key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by,
					updated_at = EXCLUDED.updated_at""", PREFIX + field, json.writeValueAsString(value), actorId, now);
		}
		audit.record("SHOP_SETTINGS_CHANGED", AuditRecorder.SITE_SETTING_ENTITY, null);
		return get();
	}

	private List<String[]> rows() {
		return jdbc.query("SELECT setting_key, value FROM site_settings WHERE setting_key LIKE 'shop.%'",
				(rs, i) -> new String[] { rs.getString(1), rs.getString(2) });
	}

	private static Values check(Values v) {
		if (v == null) {
			throw ShopSupport.validation("settings", "This is required.");
		}
		money(v.insideFee(), "insideFee");
		money(v.outsideFee(), "outsideFee");
		if (v.freeFrom() != null && v.freeFrom().signum() <= 0) {
			throw ShopSupport.validation("freeFrom", "Use an amount above zero, or leave it empty.");
		}
		range(v.codMaxOpen(), 0, 20, "codMaxOpen");
		if (v.codBlockAfterReturns() != null) {
			range(v.codBlockAfterReturns(), 1, 20, "codBlockAfterReturns");
		}
		range(v.lowStockDefault(), 0, 100, "lowStockDefault");
		range(v.newDays(), 1, 365, "newDays");
		range(v.bestCount(), 1, 50, "bestCount");
		if (v.orderPrefix() == null || !v.orderPrefix().matches("[A-Z]{1,4}")) {
			throw ShopSupport.validation("orderPrefix", "Use 1 to 4 capital letters.");
		}
		if (!"BUYERS".equals(v.reviewsWho()) && !"SIGNED_IN".equals(v.reviewsWho())) {
			throw ShopSupport.validation("reviewsWho", "Choose who may review.");
		}
		if (!"APPROVE_FIRST".equals(v.reviewsModeration()) && !"PUBLISH_AT_ONCE".equals(v.reviewsModeration())) {
			throw ShopSupport.validation("reviewsModeration", "Choose how reviews are published.");
		}
		// A field left out of the request (null) keeps its default; the policy texts are empty when left out.
		String senderName = plain(v.slipSenderName() == null ? DEFAULTS.slipSenderName() : v.slipSenderName(), "slipSenderName", 1, 120);
		String senderPhone = plain(v.slipSenderPhone(), "slipSenderPhone", 0, 32);
		String senderAddress = plain(v.slipSenderAddress() == null ? DEFAULTS.slipSenderAddress() : v.slipSenderAddress(),
				"slipSenderAddress", 0, 300);
		String policyEn = plain(v.refundPolicyEn(), "refundPolicyEn", 0, 4000);
		String policyBn = plain(v.refundPolicyBn(), "refundPolicyBn", 0, 4000);
		return new Values(v.insideFee(), v.outsideFee(), v.freeFrom(), note(v.insideDaysEn(), "insideDaysEn"),
				note(v.insideDaysBn(), "insideDaysBn"), note(v.outsideDaysEn(), "outsideDaysEn"),
				note(v.outsideDaysBn(), "outsideDaysBn"), v.codEnabled(), v.codAdvance(), v.codMaxOpen(), v.codBlockAfterReturns(),
				v.pickupEnabled(), note(v.pickupAddressEn(), "pickupAddressEn"), note(v.pickupAddressBn(), "pickupAddressBn"),
				note(v.pickupHoursEn(), "pickupHoursEn"), note(v.pickupHoursBn(), "pickupHoursBn"), v.orderPrefix(),
				note(v.invoiceFooterEn(), "invoiceFooterEn"), note(v.invoiceFooterBn(), "invoiceFooterBn"), v.lowStockDefault(),
				v.newDays(), v.bestCount(), v.studentPriceEnabled(), v.reviewsEnabled(), v.reviewsWho(), v.reviewsModeration(),
				v.reviewsText(), v.reviewsOnCards(), v.homepageRow(), v.homepageSectionId(), senderName, senderPhone, senderAddress,
				policyEn, policyBn);
	}

	/** Plain text: trimmed, never null, between {@code min} and {@code max} characters (line breaks kept). */
	private static String plain(String value, String field, int min, int max) {
		String trimmed = value == null ? "" : value.trim();
		if (trimmed.length() < min || trimmed.length() > max) {
			throw ShopSupport.validation(field, min == 0 ? "Use at most " + max + " characters." : "Use " + min + " to " + max + " characters.");
		}
		return trimmed;
	}

	private static void money(BigDecimal value, String field) {
		if (value == null || value.signum() < 0 || value.compareTo(BigDecimal.valueOf(10_000)) > 0) {
			throw ShopSupport.validation(field, "Use an amount from 0 to 10000.");
		}
	}

	private static void range(int value, int min, int max, String field) {
		if (value < min || value > max) {
			throw ShopSupport.validation(field, "Use a number from " + min + " to " + max + ".");
		}
	}

	private static String note(String value, String field) {
		String trimmed = value == null ? "" : value.trim();
		if (trimmed.length() > 500) {
			throw ShopSupport.validation(field, "Use at most 500 characters.");
		}
		return trimmed;
	}

}
