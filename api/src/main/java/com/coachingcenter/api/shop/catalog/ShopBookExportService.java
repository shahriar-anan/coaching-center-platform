package com.coachingcenter.api.shop.catalog;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.List;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.shop.ShopAccess;

/** The book list as CSV for the staff (contracts 3.3 and 6): every live book, by title, in the import's columns. */
@Service
public class ShopBookExportService {

	static final List<String> HEADER = List.of("id", "title", "subtitle", "writers", "category", "tags", "publisher", "language", "edition",
			"year", "pages", "isbn", "updated_upto", "list_price", "sale_price", "student_price", "stock", "own", "aliases", "description");

	private static final String SQL = """
			select b.id, b.title, b.subtitle, b.language, b.publisher, b.edition, b.published_year, b.pages, b.isbn, b.updated_upto,
			       b.list_price, b.sale_price, b.student_price, b.stock_qty, b.own, b.aliases, b.description, c.title_en as category,
			       (select string_agg(coalesce(nullif(w.name_en, ''), w.name_bn), ';' order by bw.position)
			          from shop_book_writers bw join shop_writers w on w.id = bw.writer_id
			          where bw.book_id = b.id and w.deleted_at is null) as writers,
			       (select string_agg(t.title_en, ';' order by t.title_en)
			          from shop_book_tags bt join shop_tags t on t.id = bt.tag_id
			          where bt.book_id = b.id and t.deleted_at is null) as tags
			from shop_books b left join shop_categories c on c.id = b.category_id
			where b.deleted_at is null
			order by b.title
			""";

	private final JdbcTemplate jdbc;

	private final ShopAccess access;

	public ShopBookExportService(JdbcTemplate jdbc, ShopAccess access) {
		this.jdbc = jdbc;
		this.access = access;
	}

	/** The CSV bytes: a byte-order mark, the header, then one line a book. A book without a count has a blank stock. */
	@Transactional(readOnly = true)
	public byte[] csv() {
		access.require(Permissions.SHOP_VIEW);
		StringBuilder csv = new StringBuilder(ShopBookCsv.BOM).append(ShopBookCsv.line(HEADER));
		RowCallbackHandler each = rs -> csv.append(ShopBookCsv.line(row(rs)));
		jdbc.query(SQL, each);
		return csv.toString().getBytes(StandardCharsets.UTF_8);
	}

	private static List<String> row(ResultSet rs) throws SQLException {
		Integer stock = rs.getObject("stock_qty", Integer.class);
		return Arrays.asList(rs.getString("id"), ShopBookCsv.guard(rs.getString("title")), ShopBookCsv.guard(rs.getString("subtitle")),
				ShopBookCsv.guard(rs.getString("writers")), ShopBookCsv.guard(rs.getString("category")),
				ShopBookCsv.guard(rs.getString("tags")), ShopBookCsv.guard(rs.getString("publisher")), rs.getString("language"),
				ShopBookCsv.guard(rs.getString("edition")), number(rs.getObject("published_year")), number(rs.getObject("pages")),
				rs.getString("isbn"), ShopBookCsv.guard(rs.getString("updated_upto")), money(rs.getBigDecimal("list_price")),
				money(rs.getBigDecimal("sale_price")), money(rs.getBigDecimal("student_price")), stock == null ? "" : stock.toString(),
				rs.getBoolean("own") ? "yes" : "no", ShopBookCsv.guard(rs.getString("aliases")),
				ShopBookCsv.guard(plain(rs.getString("description"))));
	}

	private static String number(Object value) {
		return value == null ? "" : value.toString();
	}

	private static String money(BigDecimal value) {
		return value == null ? "" : value.stripTrailingZeros().toPlainString();
	}

	/** The description without its tags, one line of text. */
	static String plain(String html) {
		if (html == null) {
			return "";
		}
		return HtmlUtils.htmlUnescape(html.replaceAll("<[^>]*>", " ")).replaceAll("\\s+", " ").trim();
	}

}
