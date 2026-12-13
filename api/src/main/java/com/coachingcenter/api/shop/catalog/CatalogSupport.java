package com.coachingcenter.api.shop.catalog;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.regex.Pattern;

import com.coachingcenter.api.shop.ShopSupport;

/** Limits and small helpers shared by the catalogue services. */
final class CatalogSupport {

	/** A category, tag, writer or set title, in one language. */
	static final int MAX_TITLE = 200;

	/** A writer's about text, in one language. */
	static final int MAX_ABOUT = 2000;

	/** A book's title and subtitle. */
	static final int MAX_BOOK_TITLE = 300;

	static final int MAX_BOOK_SHORT = 200;

	static final int MAX_EDITION = 100;

	static final int MAX_ALIASES = 1000;

	static final int MAX_CONTENTS = 10_000;

	/** The most pictures in a book's gallery, not counting the cover. */
	static final int MAX_IMAGES = 6;

	/** Money limits for a book price, in whole taka. */
	static final long MAX_PRICE = 100_000;

	static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private static final Pattern DAY = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");

	private static final Pattern ISBN = Pattern.compile("\\d{10}|\\d{13}");

	private CatalogSupport() {
	}

	/** A search pattern for {@code ilike}: the text lower-cased, with the wildcards escaped, wrapped in %. Null when blank. */
	static String like(String query) {
		if (query == null || query.isBlank()) {
			return null;
		}
		String escaped = query.trim().toLowerCase().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
		return "%" + escaped + "%";
	}

	/**
	 * A sale or campaign start. A day ({@code YYYY-MM-DD}) is the start of that day in Dhaka; an instant (ISO) is taken as it is.
	 * Null when blank.
	 */
	static Instant start(String value, String field) {
		return moment(value, field, false);
	}

	/**
	 * A sale or campaign end. A day ({@code YYYY-MM-DD}) is the last moment of that day in Dhaka, so "ends 31 Dec" runs through 31 Dec;
	 * an instant (ISO) is taken as it is. Null when blank.
	 */
	static Instant end(String value, String field) {
		return moment(value, field, true);
	}

	private static Instant moment(String value, String field, boolean endOfDay) {
		String text = value == null ? "" : value.trim();
		if (text.isEmpty()) {
			return null;
		}
		if (DAY.matcher(text).matches()) {
			try {
				LocalDate day = LocalDate.parse(text);
				Instant start = day.atStartOfDay(DHAKA).toInstant();
				return endOfDay ? start.plusSeconds(86_400).minusMillis(1) : start;
			}
			catch (DateTimeParseException exception) {
				throw ShopSupport.validation(field, "Use a date such as 2026-12-31.");
			}
		}
		try {
			return Instant.parse(text);
		}
		catch (DateTimeParseException exception) {
			throw ShopSupport.validation(field, "Use a date such as 2026-12-31.");
		}
	}

	/** A whole-taka amount from 0 to {@link #MAX_PRICE}, or null when not given. */
	static BigDecimal taka(BigDecimal value, String field, boolean required) {
		if (value == null) {
			if (required) {
				throw ShopSupport.validation(field, "This is required.");
			}
			return null;
		}
		if (value.signum() < 0 || value.compareTo(BigDecimal.valueOf(MAX_PRICE)) > 0) {
			throw ShopSupport.validation(field, "Use an amount from 0 to " + MAX_PRICE + ".");
		}
		if (value.stripTrailingZeros().scale() > 0) {
			throw ShopSupport.validation(field, "Use whole taka, without paisa.");
		}
		return value;
	}

	/** The ISBN with its dashes and spaces removed; 10 or 13 digits. Null when blank. */
	static String isbn(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		String digits = value.replaceAll("[\\s-]", "");
		if (!ISBN.matcher(digits).matches()) {
			throw ShopSupport.validation("isbn", "Use 10 or 13 digits.");
		}
		return digits;
	}

}
