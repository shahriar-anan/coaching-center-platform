package com.coachingcenter.api.shop.engage;

import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;

import com.coachingcenter.api.shop.ShopSupport;

/** What the engagement services share: a student may only review, wish for or watch a book that is published (else 404). */
final class EngageSupport {

	private EngageSupport() {
	}

	static void requirePublished(JdbcTemplate jdbc, UUID bookId) {
		Boolean ok = jdbc.queryForObject(
				"select exists (select 1 from shop_books where id = ? and deleted_at is null and status = 'PUBLISHED')", Boolean.class,
				bookId);
		if (!Boolean.TRUE.equals(ok)) {
			throw ShopSupport.notFound();
		}
	}

}
