package com.coachingcenter.api.shop;

import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Rebuilds {@code shop_books.search_text}: the lower-cased title, subtitle, writers' names in both languages, publisher, ISBN and
 * other names. Call it after every save of a book and after a writer is renamed.
 */
@Component
public class ShopSearchText {

	private final JdbcTemplate jdbc;

	public ShopSearchText(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	@Transactional
	public void refresh(UUID bookId) {
		jdbc.update("""
				update shop_books b set search_text = lower(concat_ws(' ', b.title, b.subtitle,
				    (select string_agg(concat_ws(' ', w.name_en, w.name_bn), ' ' order by bw.position)
				       from shop_book_writers bw join shop_writers w on w.id = bw.writer_id where bw.book_id = b.id),
				    b.publisher, b.isbn, b.aliases))
				where b.id = ?
				""", bookId);
	}

}
