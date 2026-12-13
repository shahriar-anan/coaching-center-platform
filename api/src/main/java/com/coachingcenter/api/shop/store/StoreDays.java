package com.coachingcenter.api.shop.store;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;

import com.coachingcenter.api.shop.ShopSupport;

/**
 * The storefront's days. A section or banner runs from one Dhaka day to another, both inclusive (contracts section 4). It is stored as
 * the start of the first day and the end of the last day, and the SQL compares Dhaka dates, so "holds today" means the Dhaka date.
 */
final class StoreDays {

	static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private StoreDays() {
	}

	static LocalDate today(Clock clock) {
		return LocalDate.now(clock.withZone(DHAKA));
	}

	/** A day as typed (YYYY-MM-DD), or null when blank. */
	static LocalDate parse(String value, String field) {
		if (value == null || value.isBlank()) {
			return null;
		}
		try {
			return LocalDate.parse(value.trim());
		}
		catch (DateTimeParseException exception) {
			throw ShopSupport.validation(field, "Use a date as YYYY-MM-DD.");
		}
	}

	static Timestamp start(LocalDate day) {
		return day == null ? null : Timestamp.from(day.atStartOfDay(DHAKA).toInstant());
	}

	static Timestamp end(LocalDate day) {
		return day == null ? null : Timestamp.from(day.atTime(23, 59, 59).atZone(DHAKA).toInstant());
	}

	static String format(Timestamp at) {
		return at == null ? null : at.toInstant().atZone(DHAKA).toLocalDate().toString();
	}

	/** The SQL test that a row's window holds on the day {@code :day}, for the table alias given. */
	static String holds(String alias) {
		return "(" + alias + ".starts_at is null or (" + alias + ".starts_at at time zone 'Asia/Dhaka')::date <= :day) and ("
				+ alias + ".ends_at is null or (" + alias + ".ends_at at time zone 'Asia/Dhaka')::date >= :day)";
	}

}
