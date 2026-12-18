package com.coachingcenter.api.shop.orders;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.PhoneNumbers;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopNotices;
import com.coachingcenter.api.shop.ShopSupport;

/** The COD blocks: the list (order staff), the create (both admins) and the remove (Master Admin only). A block by phone matches the buyer's account phone too. */
@Service
public class ShopCodBlocks {

	private static final String ENTITY = "SHOP_COD_BLOCK";

	private final NamedParameterJdbcTemplate jdbc;

	private final ShopAccess access;

	private final AuditRecorder audit;

	private final ShopNotices notices;

	public ShopCodBlocks(JdbcTemplate jdbc, ShopAccess access, AuditRecorder audit, ShopNotices notices) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.access = access;
		this.audit = audit;
		this.notices = notices;
	}

	@Transactional(readOnly = true)
	public List<ShopCodBlock> list() {
		access.require(Permissions.SHOP_ORDERS);
		return jdbc.query("""
				select b.id, b.user_id, b.phone, b.reason, b.created_at,
				    coalesce((select s.full_name from student_profiles s where s.user_id = b.user_id),
				        (select a.full_name from admin_profiles a where a.user_id = b.user_id), u.email) as user_name,
				    coalesce((select a.full_name from admin_profiles a where a.user_id = b.created_by),
				        (select s.full_name from student_profiles s where s.user_id = b.created_by)) as by_name
				from shop_cod_blocks b left join users u on u.id = b.user_id
				where b.deleted_at is null order by b.created_at desc, b.id
				""", (rs, i) -> new ShopCodBlock(rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class),
						rs.getString("user_name"), rs.getString("phone"), rs.getString("reason"),
						rs.getTimestamp("created_at").toInstant(), rs.getString("by_name")));
	}

	@Transactional
	public ShopCodBlock create(ShopCodBlockInput input) {
		access.require(Permissions.SHOP_MONEY);
		if (input == null) {
			throw ShopSupport.validation("userId", "Choose an account or a phone.");
		}
		String reason = ShopSupport.text(input.reason(), "reason", 500, true);
		String phone = null;
		if (input.phone() != null && !input.phone().isBlank()) {
			phone = PhoneNumbers.normalize(input.phone());
		}
		if (input.userId() == null && phone == null) {
			throw ShopSupport.validation("userId", "Choose an account or a phone.");
		}
		if (input.userId() != null) {
			Long exists = jdbc.queryForObject("select count(*) from users where id = :id", new MapSqlParameterSource("id", input.userId()),
					Long.class);
			if (exists == null || exists == 0) {
				throw ShopSupport.notFound();
			}
		}
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into shop_cod_blocks (id, user_id, phone, reason, created_by) values (:id, :user, :phone, :reason, :actor)
				""", new MapSqlParameterSource().addValue("id", id).addValue("user", input.userId()).addValue("phone", phone)
			.addValue("reason", reason).addValue("actor", ShopSupport.actorIdOrNull()));
		audit.record("SHOP_COD_BLOCK_CREATED", ENTITY, id);
		notices.shopSettings("COD_BLOCK", ShopSupport.actorId());
		return list().stream().filter(block -> block.id().equals(id)).findFirst().orElseThrow(ShopSupport::notFound);
	}

	@Transactional
	public void delete(UUID id) {
		access.require(Permissions.SHOP_DELETE);
		int changed = jdbc.update("update shop_cod_blocks set deleted_at = now() where id = :id and deleted_at is null",
				new MapSqlParameterSource("id", id));
		if (changed == 0) {
			throw ShopSupport.notFound();
		}
		audit.record("SHOP_COD_BLOCK_DELETED", ENTITY, id);
	}

}
