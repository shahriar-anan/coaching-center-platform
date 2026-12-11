package com.coachingcenter.api.site.content;

import static com.coachingcenter.api.site.content.ContentSupport.notFound;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The materials page for visitors: published materials only, open to anyone (blog and materials plan, decision 3). */
@Service
public class MaterialPublicService {

	private final JdbcTemplate jdbc;

	private final MaterialStaffService staff;

	public MaterialPublicService(JdbcTemplate jdbc, MaterialStaffService staff) {
		this.jdbc = jdbc;
		this.staff = staff;
	}

	public record PublicTopic(UUID id, String titleEn, String titleBn, long count) {
	}

	public record PublicMaterial(UUID id, UUID topicId, String titleEn, String titleBn, String descriptionEn, String descriptionBn,
			long byteSize, Instant publishedAt) {
	}

	/** The topics that hold at least one published material, in their set order. */
	@Transactional(readOnly = true)
	public List<PublicTopic> topics() {
		return jdbc.query("""
				select t.id, t.title_en, t.title_bn,
				       (select count(*) from site_materials m where m.topic_id = t.id and m.deleted_at is null and m.status = 'PUBLISHED') as n
				from site_material_topics t where t.deleted_at is null order by t.position, t.created_at
				""", (rs, i) -> new PublicTopic(rs.getObject("id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"),
				rs.getLong("n"))).stream().filter(topic -> topic.count() > 0).toList();
	}

	/** The published materials in the staff's order. {@code topicId} and {@code q} (a title or description) may be null. */
	@Transactional(readOnly = true)
	public List<PublicMaterial> list(UUID topicId, String q) {
		List<Object> args = new ArrayList<>();
		StringBuilder where = new StringBuilder(" where m.deleted_at is null and m.status = 'PUBLISHED'");
		if (topicId != null) {
			where.append(" and m.topic_id = ?");
			args.add(topicId);
		}
		if (q != null && !q.isBlank()) {
			where.append(" and (m.title_en ilike ? or m.title_bn ilike ? or m.description_en ilike ? or m.description_bn ilike ?)");
			String like = "%" + q.trim().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
			for (int i = 0; i < 4; i++) {
				args.add(like);
			}
		}
		return jdbc.query("""
				select m.id, m.topic_id, m.title_en, m.title_bn, m.description_en, m.description_bn, m.byte_size, m.published_at
				from site_materials m
				""" + where + " order by m.position, m.published_at desc", MaterialPublicService::material, args.toArray());
	}

	/** The PDF of a published material: the viewing copy for the page, the original when {@code download}. */
	@Transactional(readOnly = true)
	public MaterialStaffService.OpenPdf file(UUID id, boolean download) {
		List<String[]> rows = jdbc.query("""
				select stored_name, original_name from site_materials
				where id = ? and deleted_at is null and status = 'PUBLISHED' and stored_name is not null
				""", (rs, i) -> new String[] { rs.getString(1), rs.getString(2) }, id);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return staff.open(rows.get(0)[0], rows.get(0)[1], !download);
	}

	private static PublicMaterial material(ResultSet rs, int row) throws SQLException {
		var published = rs.getTimestamp("published_at");
		return new PublicMaterial(rs.getObject("id", UUID.class), rs.getObject("topic_id", UUID.class), rs.getString("title_en"),
				rs.getString("title_bn"), rs.getString("description_en"), rs.getString("description_bn"), rs.getLong("byte_size"),
				published == null ? null : published.toInstant());
	}

}
