package com.coachingcenter.api.shop.store;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.shop.ShopFiles;
import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.ShopStock;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.store.BookCards.Row;
import com.coachingcenter.api.shop.store.StoreViews.BookCard;
import com.coachingcenter.api.shop.store.StoreViews.BookDetail;
import com.coachingcenter.api.shop.store.StoreViews.DeliveryInfo;
import com.coachingcenter.api.shop.store.StoreViews.ImageRef;
import com.coachingcenter.api.shop.store.StoreViews.NamedCount;
import com.coachingcenter.api.shop.store.StoreViews.NamedRef;
import com.coachingcenter.api.shop.store.StoreViews.Related;
import com.coachingcenter.api.shop.store.StoreViews.SetBook;
import com.coachingcenter.api.shop.store.StoreViews.SetCard;
import com.coachingcenter.api.shop.store.StoreViews.SetDetail;
import com.coachingcenter.api.shop.store.StoreViews.ShopInfo;
import com.coachingcenter.api.shop.store.StoreViews.WriterDetail;
import com.coachingcenter.api.shop.store.StoreViews.WriterPage;

/**
 * The book page, its related lists, the writer and set pages, the category and tag lists, the delivery info and the public files
 * (contracts 3.1). Everything here is for published books only; a draft, a hidden or a deleted book is 404.
 */
@Service
public class BookPublicService {

	/** How many books each related list holds, and how many books a writer page lists. */
	static final int RELATED = 8;

	static final int WRITER_BOOKS = 200;

	private final NamedParameterJdbcTemplate jdbc;

	private final BookCards cards;

	private final ShopPricing pricing;

	private final ShopSettings settings;

	private final ShopFiles files;

	public BookPublicService(JdbcTemplate jdbc, BookCards cards, ShopPricing pricing, ShopSettings settings, ShopFiles files) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.cards = cards;
		this.pricing = pricing;
		this.settings = settings;
		this.files = files;
	}

	/** The book page: the card, the details, the sets it is in, and the delivery terms. */
	@Transactional(readOnly = true)
	public BookDetail book(UUID id, ShopPricing.Context ctx) {
		BookCards.Session session = cards.session(ctx);
		Row row = publishedRows(List.of(id)).stream().findFirst().orElseThrow(ShopSupport::notFound);
		BookCard card = session.cards(List.of(row)).stream().findFirst().orElseThrow(ShopSupport::notFound);
		Facts facts = jdbc.queryForObject("""
				select edition, published_year, updated_upto, pages, isbn, description, contents,
				    sample_stored_name is not null as has_sample
				from shop_books where id = :id
				""", new MapSqlParameterSource("id", id), (rs, i) -> new Facts(rs.getString("edition"),
				rs.getObject("published_year", Integer.class), rs.getString("updated_upto"),
				rs.getObject("pages", Integer.class), rs.getString("isbn"), rs.getString("description"),
				rs.getString("contents"), rs.getBoolean("has_sample")));
		NamedRef category = row.categoryId() == null ? null : jdbc.query("""
				select id, title_en, title_bn from shop_categories where id = :id and deleted_at is null
				""", new MapSqlParameterSource("id", row.categoryId()), (rs, i) -> namedRef(rs)).stream().findFirst().orElse(null);
		List<NamedRef> tags = jdbc.query("""
				select t.id, t.title_en, t.title_bn from shop_book_tags bt
				join shop_tags t on t.id = bt.tag_id
				where bt.book_id = :id and t.deleted_at is null
				order by t.position, t.title_en
				""", new MapSqlParameterSource("id", id), (rs, i) -> namedRef(rs));
		List<ImageRef> images = jdbc.query("""
				select id from shop_book_images where book_id = :id order by position, created_at
				""", new MapSqlParameterSource("id", id), (rs, i) -> {
			UUID imageId = rs.getObject("id", UUID.class);
			return new ImageRef(imageId, "/api/v1/public/shop/books/" + id + "/images/" + imageId);
		});
		List<UUID> setIds = jdbc.queryForList("""
				select s.id from shop_set_books sb
				join shop_sets s on s.id = sb.set_id and s.status = 'PUBLISHED' and s.deleted_at is null
				where sb.book_id = :id
				order by s.position, s.created_at
				""", new MapSqlParameterSource("id", id), UUID.class);
		String sampleUrl = facts.hasSample() ? "/api/v1/public/shop/books/" + id + "/sample" : null;
		ShopSettings.Values values = session.values();
		return new BookDetail(card.id(), card.title(), card.subtitle(), card.language(), card.writers(), card.publisher(),
				card.coverUrl(), card.price(), card.availability(), card.stockLeft(), card.badges(), card.rating(), card.own(),
				card.categoryId(), category, tags, facts.edition(), facts.year(), facts.updatedUpto(), facts.pages(), facts.isbn(),
				facts.description(), facts.contents(), images, sampleUrl, sets(setIds, ctx), DeliveryInfo.of(values),
				values.reviewsEnabled());
	}

	/** Books bought with this one (in the same confirmed orders), then the rest of its sets, then the same writers and category. */
	@Transactional(readOnly = true)
	public Related related(UUID id, ShopPricing.Context ctx) {
		if (publishedRows(List.of(id)).isEmpty()) {
			throw ShopSupport.notFound();
		}
		MapSqlParameterSource params = new MapSqlParameterSource("id", id).addValue("limit", RELATED);
		List<UUID> bought = new ArrayList<>(jdbc.queryForList("""
				select i2.book_id from shop_order_items i1
				join shop_orders o on o.id = i1.order_id and o.status in (%s)
				join shop_order_items i2 on i2.order_id = o.id and i2.book_id is not null and i2.book_id <> :id
				join shop_books b on b.id = i2.book_id and %s
				where i1.book_id = :id
				group by i2.book_id
				order by count(distinct o.id) desc, max(o.created_at) desc, i2.book_id
				limit :limit
				""".formatted(BookBrowse.SOLD_STATUSES, BookBrowse.BASE), params, UUID.class));
		if (bought.size() < RELATED) {
			Set<UUID> have = new HashSet<>(bought);
			have.add(id);
			for (UUID mate : jdbc.queryForList("""
					select sb2.book_id from shop_set_books sb1
					join shop_sets s on s.id = sb1.set_id and s.status = 'PUBLISHED' and s.deleted_at is null
					join shop_set_books sb2 on sb2.set_id = sb1.set_id and sb2.book_id <> :id
					join shop_books b on b.id = sb2.book_id and %s
					where sb1.book_id = :id
					group by sb2.book_id
					order by min(s.position), min(sb2.position), sb2.book_id
					""".formatted(BookBrowse.BASE), params, UUID.class)) {
				if (bought.size() >= RELATED) {
					break;
				}
				if (have.add(mate)) {
					bought.add(mate);
				}
			}
		}
		List<UUID> byWriter = jdbc.queryForList("""
				select b.id from shop_books b
				where %s and b.id <> :id
				    and exists (select 1 from shop_book_writers bw
				        where bw.book_id = b.id and bw.writer_id in (select writer_id from shop_book_writers where book_id = :id))
				order by b.published_at desc nulls last, b.id
				limit :limit
				""".formatted(BookBrowse.BASE), params, UUID.class);
		List<UUID> inCategory = jdbc.queryForList("""
				select b.id from shop_books b
				where %s and b.id <> :id and b.category_id is not null
				    and b.category_id = (select category_id from shop_books where id = :id)
				order by b.published_at desc nulls last, b.id
				limit :limit
				""".formatted(BookBrowse.BASE), params, UUID.class);
		Set<UUID> all = new LinkedHashSet<>();
		all.addAll(bought);
		all.addAll(byWriter);
		all.addAll(inCategory);
		Map<UUID, Row> rows = rowsById(all);
		BookCards.Session session = cards.session(ctx);
		return new Related(session.cards(inOrder(bought, rows)), session.cards(inOrder(byWriter, rows)),
				session.cards(inOrder(inCategory, rows)));
	}

	/** A writer and the books by them that are published, newest first. */
	@Transactional(readOnly = true)
	public WriterPage writer(UUID id, ShopPricing.Context ctx) {
		WriterDetail writer = jdbc.query("""
				select id, name_en, name_bn, about_en, about_bn from shop_writers where id = :id and deleted_at is null
				""", new MapSqlParameterSource("id", id), (rs, i) -> new WriterDetail(rs.getObject("id", UUID.class),
				rs.getString("name_en"), rs.getString("name_bn"), rs.getString("about_en"), rs.getString("about_bn")))
			.stream().findFirst().orElseThrow(ShopSupport::notFound);
		List<Row> rows = jdbc.query("""
				select %s from shop_books b
				join shop_book_writers bw on bw.book_id = b.id
				where bw.writer_id = :id and %s
				order by b.published_at desc nulls last, b.id
				limit :limit
				""".formatted(BookCards.COLUMNS, BookBrowse.BASE), new MapSqlParameterSource("id", id)
			.addValue("limit", WRITER_BOOKS), (rs, i) -> Row.map(rs));
		return new WriterPage(writer, cards.session(ctx).cards(rows));
	}

	/** A published set with its books. A set with no published books still shows, with {@code available} false. */
	@Transactional(readOnly = true)
	public SetDetail set(UUID id, ShopPricing.Context ctx) {
		List<String[]> texts = jdbc.query("""
				select description_en, description_bn from shop_sets
				where id = :id and status = 'PUBLISHED' and deleted_at is null
				""", new MapSqlParameterSource("id", id), (rs, i) -> new String[] { rs.getString(1), rs.getString(2) });
		if (texts.isEmpty()) {
			throw ShopSupport.notFound();
		}
		SetCard card = sets(List.of(id), ctx).stream().findFirst().orElseThrow(ShopSupport::notFound);
		List<Row> rows = jdbc.query("""
				select %s from shop_books b
				join shop_set_books sb on sb.book_id = b.id
				where sb.set_id = :id and %s
				order by sb.position, b.id
				""".formatted(BookCards.COLUMNS, BookBrowse.BASE), new MapSqlParameterSource("id", id), (rs, i) -> Row.map(rs));
		return new SetDetail(card.id(), card.titleEn(), card.titleBn(), card.price(), card.listTotal(), card.save(), card.books(),
				card.available(), texts.get(0)[0], texts.get(0)[1], cards.session(ctx).cards(rows));
	}

	/**
	 * Cards of the given sets, in the same order. A set is sold at its own price; {@code listTotal} is the sum of the single (shown)
	 * prices of its published books, and {@code save} is what the set takes off that. {@code available} needs every book of the set
	 * to be published, in stock, and at least one book. Sets that are not published are left out.
	 */
	@Transactional(readOnly = true)
	public List<SetCard> sets(Collection<UUID> setIds, ShopPricing.Context ctx) {
		if (setIds.isEmpty()) {
			return List.of();
		}
		MapSqlParameterSource params = new MapSqlParameterSource("ids", setIds);
		Map<UUID, SetHead> heads = new HashMap<>();
		for (SetHead head : jdbc.query("""
				select id, price, title_en, title_bn from shop_sets
				where id in (:ids) and status = 'PUBLISHED' and deleted_at is null
				""", params, (rs, i) -> new SetHead(rs.getObject("id", UUID.class), rs.getBigDecimal("price"),
				rs.getString("title_en"), rs.getString("title_bn")))) {
			heads.put(head.id(), head);
		}
		List<SetLine> lines = jdbc.query("""
				select sb.set_id, b.id, b.title, b.status, b.deleted_at, b.stock_qty, b.manual_in_stock,
				    b.cover_stored_name is not null as has_cover, b.updated_at
				from shop_set_books sb join shop_books b on b.id = sb.book_id
				where sb.set_id in (:ids)
				order by sb.set_id, sb.position, b.id
				""", params, (rs, i) -> new SetLine(rs.getObject("set_id", UUID.class), rs.getObject("id", UUID.class),
				rs.getString("title"), "PUBLISHED".equals(rs.getString("status")) && rs.getTimestamp("deleted_at") == null,
				ShopStock.buyable(rs.getObject("stock_qty", Integer.class), rs.getBoolean("manual_in_stock")),
				rs.getBoolean("has_cover"), rs.getTimestamp("updated_at") == null ? null : rs.getTimestamp("updated_at").toInstant()));
		Set<UUID> bookIds = new LinkedHashSet<>();
		lines.forEach(line -> bookIds.add(line.bookId()));
		Map<UUID, ShopPricing.Price> shown = pricing.prices(bookIds, ctx);
		List<SetCard> result = new ArrayList<>();
		for (UUID setId : setIds) {
			SetHead head = heads.get(setId);
			if (head == null) {
				continue;
			}
			BigDecimal price = head.price();
			List<SetLine> mine = lines.stream().filter(line -> line.setId().equals(setId)).toList();
			BigDecimal listTotal = BigDecimal.ZERO;
			List<SetBook> books = new ArrayList<>();
			boolean allReady = !mine.isEmpty();
			for (SetLine line : mine) {
				allReady = allReady && line.published() && line.buyable();
				if (line.published() && shown.containsKey(line.bookId())) {
					listTotal = listTotal.add(shown.get(line.bookId()).price());
					books.add(new SetBook(line.bookId(), line.title(), BookCards.coverUrl(line.bookId(), line.hasCover(),
							line.updatedAt())));
				}
			}
			BigDecimal save = listTotal.subtract(price).max(BigDecimal.ZERO);
			result.add(new SetCard(setId, head.titleEn(), head.titleBn(), price, listTotal, save, books, allReady));
		}
		return result;
	}

	@Transactional(readOnly = true)
	public List<NamedCount> categories() {
		return jdbc.query("""
				select c.id, c.title_en, c.title_bn, count(b.id) as n from shop_categories c
				join shop_books b on b.category_id = c.id and %s
				where c.deleted_at is null
				group by c.id, c.title_en, c.title_bn, c.position
				order by c.position, c.title_en
				""".formatted(BookBrowse.BASE), new MapSqlParameterSource(), (rs, i) -> new NamedCount(
				rs.getObject("id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"), rs.getLong("n")));
	}

	@Transactional(readOnly = true)
	public List<NamedCount> tags() {
		return jdbc.query("""
				select t.id, t.title_en, t.title_bn, count(*) as n from shop_tags t
				join shop_book_tags bt on bt.tag_id = t.id
				join shop_books b on b.id = bt.book_id and %s
				where t.deleted_at is null
				group by t.id, t.title_en, t.title_bn, t.position
				order by t.position, t.title_en
				""".formatted(BookBrowse.BASE), new MapSqlParameterSource(), (rs, i) -> new NamedCount(
				rs.getObject("id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"), rs.getLong("n")));
	}

	@Transactional(readOnly = true)
	public ShopInfo info() {
		return ShopInfo.of(settings.get());
	}

	/** A book's cover, or 404 (also when it has none). */
	@Transactional(readOnly = true)
	public ResponseEntity<InputStreamResource> cover(UUID id) {
		FileRef ref = publishedFile("b.cover_stored_name, b.cover_content_type", id);
		return files.image(ref.stored(), ref.meta(), true);
	}

	/** A gallery picture of a published book. */
	@Transactional(readOnly = true)
	public ResponseEntity<InputStreamResource> image(UUID bookId, UUID imageId) {
		List<FileRef> refs = jdbc.query("""
				select i.stored_name, i.content_type from shop_book_images i
				join shop_books b on b.id = i.book_id and %s
				where i.id = :imageId and i.book_id = :bookId
				""".formatted(BookBrowse.BASE), new MapSqlParameterSource("imageId", imageId).addValue("bookId", bookId),
				(rs, i) -> new FileRef(rs.getString(1), rs.getString(2)));
		if (refs.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return files.image(refs.get(0).stored(), refs.get(0).meta(), true);
	}

	/** The Look-inside PDF of a published book (the viewing copy when there is one). */
	@Transactional(readOnly = true)
	public ResponseEntity<InputStreamResource> sample(UUID id) {
		FileRef ref = publishedFile("b.sample_stored_name, b.sample_original_name", id);
		return files.pdf(ref.stored(), ref.meta(), true);
	}

	/** The rows of the published books among the ids, with {@link BookCards#COLUMNS}. */
	private List<Row> publishedRows(Collection<UUID> ids) {
		return jdbc.query("select %s from shop_books b where b.id in (:ids) and %s".formatted(BookCards.COLUMNS, BookBrowse.BASE),
				new MapSqlParameterSource("ids", ids), (rs, i) -> Row.map(rs));
	}

	private Map<UUID, Row> rowsById(Collection<UUID> ids) {
		Map<UUID, Row> rows = new HashMap<>();
		if (ids.isEmpty()) {
			return rows;
		}
		for (Row row : publishedRows(ids)) {
			rows.put(row.id(), row);
		}
		return rows;
	}

	private static List<Row> inOrder(List<UUID> ids, Map<UUID, Row> rows) {
		List<Row> ordered = new ArrayList<>();
		for (UUID id : ids) {
			if (rows.containsKey(id)) {
				ordered.add(rows.get(id));
			}
		}
		return ordered;
	}

	/** A published book's file columns: the stored name, then one more column (the type or the original name). */
	private FileRef publishedFile(String columns, UUID id) {
		List<FileRef> refs = jdbc.query("select %s from shop_books b where b.id = :id and %s".formatted(columns, BookBrowse.BASE),
				new MapSqlParameterSource("id", id), (rs, i) -> new FileRef(rs.getString(1), rs.getString(2)));
		if (refs.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return refs.get(0);
	}

	private static NamedRef namedRef(ResultSet rs) throws SQLException {
		return new NamedRef(rs.getObject("id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"));
	}

	/** The book's detail-only columns. */
	private record Facts(String edition, Integer year, String updatedUpto, Integer pages, String isbn, String description,
			String contents, boolean hasSample) {
	}

	/** A stored file and its content type (pictures) or its original name (PDFs). */
	private record FileRef(String stored, String meta) {
	}

	/** A published set's own columns. */
	private record SetHead(UUID id, BigDecimal price, String titleEn, String titleBn) {
	}

	/** One book of a set, with the flags a set card needs. */
	private record SetLine(UUID setId, UUID bookId, String title, boolean published, boolean buyable, boolean hasCover,
			Instant updatedAt) {
	}

}
