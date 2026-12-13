package com.coachingcenter.api.shop.catalog;

/** Limits and small helpers shared by the catalogue services. */
final class CatalogSupport {

	/** A category, tag, writer or set title, in one language. */
	static final int MAX_TITLE = 200;

	/** A writer's about text, in one language. */
	static final int MAX_ABOUT = 2000;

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

}
