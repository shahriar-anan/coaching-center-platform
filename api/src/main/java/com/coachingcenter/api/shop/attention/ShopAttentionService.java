package com.coachingcenter.api.shop.attention;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopSettings;

/**
 * The numbers of the sidebar and the "needs your attention" strip (contracts 3.9). Each group is one query. The order counts copy
 * {@code ShopOverviews.needAction()}; the stock counts follow {@code ShopStock.availability}, so low and out never overlap.
 */
@Service
public class ShopAttentionService {

	/** The counts. {@code toConfirm} is every placed order; {@code toConfirmByPhone} is the cash-on-delivery ones not yet confirmed by phone. */
	public record Counts(long toConfirm, long toConfirmByPhone, long toPack, long toShip, long refundsDue, long outOfStock, long lowStock,
			long reviewsPending) {
	}

	private final JdbcTemplate jdbc;

	private final ShopAccess access;

	private final ShopSettings settings;

	public ShopAttentionService(JdbcTemplate jdbc, ShopAccess access, ShopSettings settings) {
		this.jdbc = jdbc;
		this.access = access;
		this.settings = settings;
	}

	@Transactional(readOnly = true)
	public Counts counts() {
		access.require(Permissions.SHOP_VIEW);
		Long placed = jdbc.queryForObject("select count(*) from shop_orders where status = 'PLACED'", Long.class);
		Long toConfirmByPhone = jdbc.queryForObject("""
				select count(*) from shop_orders where status = 'PLACED' and payment_kind = 'COD' and not phone_confirmed
				""", Long.class);
		Long toPack = jdbc.queryForObject("""
				select count(*) from shop_orders where status = 'CONFIRMED' and delivery_kind <> 'PICKUP'
				""", Long.class);
		Long toShip = jdbc.queryForObject("select count(*) from shop_orders where status = 'PACKED'", Long.class);
		Long refundsDue = jdbc.queryForObject("""
				select count(*) from shop_orders
				where status in ('CANCELLED', 'RETURNED', 'EXPIRED') and paid > coalesce(refund_amount, 0)
				""", Long.class);
		int defaultLow = settings.get().lowStockDefault();
		Long outOfStock = jdbc.queryForObject("""
				select count(*) from shop_books b
				where b.deleted_at is null and b.status = 'PUBLISHED'
				    and ((b.stock_qty is null and not b.manual_in_stock) or b.stock_qty <= 0)
				""", Long.class);
		Long lowStock = jdbc.queryForObject("""
				select count(*) from shop_books b
				where b.deleted_at is null and b.status = 'PUBLISHED'
				    and b.stock_qty > 0 and b.stock_qty <= coalesce(b.low_stock_level, ?)
				""", Long.class, defaultLow);
		Long reviewsPending = jdbc.queryForObject("""
				select count(*) from shop_reviews r join shop_books b on b.id = r.book_id where r.status = 'PENDING'
				""", Long.class);
		return new Counts(nz(placed), nz(toConfirmByPhone), nz(toPack), nz(toShip), nz(refundsDue), nz(outOfStock), nz(lowStock),
				nz(reviewsPending));
	}

	private static long nz(Long value) {
		return value == null ? 0 : value;
	}

}
