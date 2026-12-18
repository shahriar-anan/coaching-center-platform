package com.coachingcenter.api.shop.activity;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * The JSON shapes of the library activity API and the book facts (docs/staff-library/PLAN.md section 4.4). Field names are part of the
 * contract with the web pages, so do not rename them.
 */
public final class ShopActivities {

	private ShopActivities() {
	}

	/** One audit row of the bookstore: who changed what, when, and the item it was about (its label, or null when it is gone). */
	public record ActivityRow(UUID id, Instant at, UUID actorId, String actorName, String action, String entityType, UUID entityId,
			String entityLabel) {
	}

	/** A page of the activity list, newest first. */
	public record ActivityPage(List<ActivityRow> items, int page, int size, long total) {
	}

	/** The book editor's facts: the last bookstore change and the copies sold so far, online and offline. */
	public record BookFacts(Instant lastChangedAt, String lastChangedByName, long soldOnline, long soldOffline) {
	}

	/** A staff member for the filter: a Master or System Admin, by name. */
	public record StaffName(UUID id, String name) {
	}

}
