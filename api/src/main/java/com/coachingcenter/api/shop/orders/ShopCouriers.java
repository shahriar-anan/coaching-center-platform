package com.coachingcenter.api.shop.orders;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopNotices;
import com.coachingcenter.api.shop.ShopSupport;

/**
 * The couriers the staff ship with. A courier that an order still uses cannot be deleted (courierInUse); it is deactivated instead. Couriers
 * are money settings: both admins change them.
 */
@Service
public class ShopCouriers {

	private static final String ENTITY = "SHOP_COURIER";

	private final NamedParameterJdbcTemplate jdbc;

	private final ShopAccess access;

	private final AuditRecorder audit;

	private final ShopNotices notices;

	public ShopCouriers(JdbcTemplate jdbc, ShopAccess access, AuditRecorder audit, ShopNotices notices) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.access = access;
		this.audit = audit;
		this.notices = notices;
	}

	@Transactional(readOnly = true)
	public List<ShopCourier> list() {
		access.require(Permissions.SHOP_VIEW);
		return jdbc.query("select id, name, tracking_url, active, position from shop_couriers where deleted_at is null order by position, name",
				(rs, i) -> row(rs));
	}

	@Transactional
	public ShopCourier create(ShopCourierInput input) {
		access.require(Permissions.SHOP_MONEY);
		Fields fields = fields(input);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into shop_couriers (id, name, tracking_url, active, position) values (:id, :name, :url, :active, :position)
				""", fields.params().addValue("id", id));
		audit.record("SHOP_COURIER_CREATED", ENTITY, id);
		notices.shopSettings("COURIER", ShopSupport.actorId());
		return find(id);
	}

	@Transactional
	public ShopCourier update(UUID id, ShopCourierInput input) {
		access.require(Permissions.SHOP_MONEY);
		find(id);
		Fields fields = fields(input);
		jdbc.update("""
				update shop_couriers set name = :name, tracking_url = :url, active = :active, position = :position where id = :id
				""", fields.params().addValue("id", id));
		audit.record("SHOP_COURIER_UPDATED", ENTITY, id);
		notices.shopSettings("COURIER", ShopSupport.actorId());
		return find(id);
	}

	/** Soft-deletes a courier no order uses. A courier in use is refused: deactivate it instead. */
	@Transactional
	public void delete(UUID id) {
		access.require(Permissions.SHOP_DELETE);
		find(id);
		Long used = jdbc.queryForObject("select count(*) from shop_orders where courier_id = :id",
				new MapSqlParameterSource("id", id), Long.class);
		if (used != null && used > 0) {
			throw ShopErrors.refuse("courierInUse");
		}
		jdbc.update("update shop_couriers set deleted_at = now() where id = :id", new MapSqlParameterSource("id", id));
		audit.record("SHOP_COURIER_DELETED", ENTITY, id);
	}

	private ShopCourier find(UUID id) {
		return jdbc.query("select id, name, tracking_url, active, position from shop_couriers where id = :id and deleted_at is null",
				new MapSqlParameterSource("id", id), (rs, i) -> row(rs)).stream().findFirst().orElseThrow(ShopSupport::notFound);
	}

	private static Fields fields(ShopCourierInput input) {
		if (input == null) {
			throw ShopSupport.validation("name", "This is required.");
		}
		String name = ShopSupport.text(input.name(), "name", 100, true);
		String url = ShopSupport.text(input.trackingUrl(), "trackingUrl", 500, false);
		int position = input.position() == null ? 0 : input.position();
		if (position < 0 || position > 9999) {
			throw ShopSupport.validation("position", "Use a number from 0 to 9999.");
		}
		boolean active = input.active() == null || input.active();
		return new Fields(new MapSqlParameterSource().addValue("name", name).addValue("url", url).addValue("active", active)
			.addValue("position", position));
	}

	private static ShopCourier row(java.sql.ResultSet rs) throws java.sql.SQLException {
		return new ShopCourier(rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("tracking_url"),
				rs.getBoolean("active"), rs.getInt("position"));
	}

	private record Fields(MapSqlParameterSource params) {
	}

}
