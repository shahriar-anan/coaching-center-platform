package com.coachingcenter.api.shop.catalog;

import java.util.List;

/** A page of a staff list: its items, the total, the page asked for (0-based) and whether more pages follow. */
public record StaffPage<T>(List<T> items, long total, int page, boolean hasMore) {

	public static <T> StaffPage<T> of(List<T> items, long total, int page, int size) {
		return new StaffPage<>(items, total, page, (long) (page + 1) * size < total);
	}

}
