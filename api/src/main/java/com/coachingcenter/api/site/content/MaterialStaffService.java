package com.coachingcenter.api.site.content;

import static com.coachingcenter.api.site.content.ContentSupport.actorId;
import static com.coachingcenter.api.site.content.ContentSupport.denied;
import static com.coachingcenter.api.site.content.ContentSupport.notFound;
import static com.coachingcenter.api.site.content.ContentSupport.text;
import static com.coachingcenter.api.site.content.ContentSupport.validation;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.files.LocalFileStorage;
import com.coachingcenter.api.files.PdfUploads;
import com.coachingcenter.api.files.PdfViewCopies;
import com.coachingcenter.api.lms.LmsErrors;

/**
 * Materials for the staff screens (docs/ui-overhaul/blog-materials-plan.md, section 4): PDFs with a title and description in both
 * languages, grouped by topic. A draft may have no PDF yet; publishing needs one. Permissions follow the notice board: drafts and
 * topics need SITE_NOTICE_EDIT; changing a published or hidden material, publishing, hiding, ordering and deleting need
 * SITE_NOTICE_PUBLISH (the Master Admin).
 */
@Service
public class MaterialStaffService {

	static final String ENTITY = "SITE_MATERIAL";

	static final String TOPIC_ENTITY = "SITE_MATERIAL_TOPIC";

	static final int MAX_TITLE = 300;

	static final int MAX_DESCRIPTION = 2000;

	static final int MAX_TOPIC = 200;

	/** The largest PDF. */
	static final long MAX_PDF_BYTES = 50L * 1024 * 1024;

	private static final String SELECT = """
			select m.id, m.topic_id, m.title_en, m.title_bn, m.description_en, m.description_bn, m.stored_name, m.original_name,
			       m.byte_size, m.status, m.position, m.published_at, m.created_at, m.updated_at
			from site_materials m
			""";

	private final JdbcTemplate jdbc;

	private final AuditRecorder audit;

	private final PermissionChecker permissions;

	private final PdfUploads pdfs;

	private final PdfViewCopies viewCopies;

	private final LocalFileStorage fileStorage;

	public MaterialStaffService(JdbcTemplate jdbc, AuditRecorder audit, PermissionChecker permissions, PdfUploads pdfs,
			PdfViewCopies viewCopies, LocalFileStorage fileStorage) {
		this.jdbc = jdbc;
		this.audit = audit;
		this.permissions = permissions;
		this.pdfs = pdfs;
		this.viewCopies = viewCopies;
		this.fileStorage = fileStorage;
	}

	public record TopicInput(String titleEn, String titleBn) {
	}

	public record Topic(UUID id, String titleEn, String titleBn, int position, long materialCount) {
	}

	public record MaterialInput(UUID topicId, String titleEn, String titleBn, String descriptionEn, String descriptionBn) {
	}

	public record StaffMaterial(UUID id, UUID topicId, String titleEn, String titleBn, String descriptionEn, String descriptionBn,
			boolean hasFile, String fileName, Long byteSize, String status, int position, Instant publishedAt, Instant createdAt,
			Instant updatedAt) {
	}

	public record Order(List<UUID> ids) {
	}

	// ---- topics ---------------------------------------------------------------------------------------------------

	@Transactional(readOnly = true)
	public List<Topic> topics() {
		requireEdit();
		return topics0();
	}

	@Transactional
	public Topic createTopic(TopicInput input) {
		requireEdit();
		String en = text(input == null ? null : input.titleEn(), "titleEn", MAX_TOPIC, true);
		String bn = text(input == null ? null : input.titleBn(), "titleBn", MAX_TOPIC, true);
		UUID id = UUID.randomUUID();
		Integer last = jdbc.queryForObject("select coalesce(max(position), -1) from site_material_topics where deleted_at is null",
				Integer.class);
		jdbc.update("insert into site_material_topics (id, title_en, title_bn, position) values (?, ?, ?, ?)", id, en, bn,
				(last == null ? -1 : last) + 1);
		audit.record("SITE_MATERIAL_TOPIC_CREATED", TOPIC_ENTITY, id);
		return topic(id);
	}

	@Transactional
	public Topic updateTopic(UUID id, TopicInput input) {
		requireEdit();
		topic(id);
		String en = text(input == null ? null : input.titleEn(), "titleEn", MAX_TOPIC, true);
		String bn = text(input == null ? null : input.titleBn(), "titleBn", MAX_TOPIC, true);
		jdbc.update("update site_material_topics set title_en = ?, title_bn = ?, updated_at = now() where id = ?", en, bn, id);
		audit.record("SITE_MATERIAL_TOPIC_UPDATED", TOPIC_ENTITY, id);
		return topic(id);
	}

	/** A topic that still holds materials cannot be deleted. */
	@Transactional
	public void deleteTopic(UUID id) {
		requirePublish();
		Topic topic = topic(id);
		if (topic.materialCount() > 0) {
			throw LmsErrors.refuse("topicInUse");
		}
		jdbc.update("update site_material_topics set deleted_at = now(), updated_at = now() where id = ?", id);
		audit.record("SITE_MATERIAL_TOPIC_DELETED", TOPIC_ENTITY, id);
	}

	private Topic topic(UUID id) {
		return topics0().stream().filter(topic -> topic.id().equals(id)).findFirst().orElseThrow(ContentSupport::notFound);
	}

	private List<Topic> topics0() {
		return jdbc.query("""
				select t.id, t.title_en, t.title_bn, t.position,
				       (select count(*) from site_materials m where m.topic_id = t.id and m.deleted_at is null) as n
				from site_material_topics t where t.deleted_at is null order by t.position, t.created_at
				""", (rs, i) -> new Topic(rs.getObject("id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"),
				rs.getInt("position"), rs.getLong("n")));
	}

	// ---- materials ------------------------------------------------------------------------------------------------

	/** By topic order then position. Either filter may be null. */
	@Transactional(readOnly = true)
	public List<StaffMaterial> list(UUID topicId, String status) {
		requireEdit();
		List<Object> args = new ArrayList<>();
		StringBuilder where = new StringBuilder(" where m.deleted_at is null");
		if (topicId != null) {
			where.append(" and m.topic_id = ?");
			args.add(topicId);
		}
		if (status != null && !status.isBlank()) {
			where.append(" and m.status = ?");
			args.add(status);
		}
		return jdbc.query(SELECT + where + " order by m.position, m.created_at desc", MaterialStaffService::material, args.toArray());
	}

	@Transactional(readOnly = true)
	public StaffMaterial get(UUID id) {
		requireEdit();
		return find(id);
	}

	@Transactional
	public StaffMaterial create(MaterialInput input) {
		requireEdit();
		Clean clean = clean(input);
		UUID id = UUID.randomUUID();
		UUID actor = actorId();
		Integer last = jdbc.queryForObject("select coalesce(max(position), -1) from site_materials where deleted_at is null",
				Integer.class);
		jdbc.update("""
				insert into site_materials (id, topic_id, title_en, title_bn, description_en, description_bn, status, position,
				    created_by, updated_by)
				values (?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?)
				""", id, clean.topicId(), clean.titleEn(), clean.titleBn(), clean.descriptionEn(), clean.descriptionBn(),
				(last == null ? -1 : last) + 1, actor, actor);
		audit.record("SITE_MATERIAL_CREATED", ENTITY, id);
		return find(id);
	}

	@Transactional
	public StaffMaterial update(UUID id, MaterialInput input) {
		Row row = lock(id);
		requireFor(row.status());
		Clean clean = clean(input);
		jdbc.update("""
				update site_materials set topic_id = ?, title_en = ?, title_bn = ?, description_en = ?, description_bn = ?,
				    updated_by = ?, updated_at = now()
				where id = ?
				""", clean.topicId(), clean.titleEn(), clean.titleBn(), clean.descriptionEn(), clean.descriptionBn(), actorId(), id);
		audit.record("SITE_MATERIAL_UPDATED", ENTITY, id);
		return find(id);
	}

	/** Sets the PDF, replacing an earlier one. The old file goes after the commit. */
	@Transactional
	public StaffMaterial setFile(UUID id, MultipartFile file) {
		Row row = lock(id);
		requireFor(row.status());
		LocalFileStorage.StoredFile stored = pdfs.store(file, MAX_PDF_BYTES);
		// Registered straight away: the old file goes after a commit, the new one goes after a rollback.
		fileStorage.commitReplacement(stored.storedFileName(), row.storedName());
		jdbc.update("""
				update site_materials set stored_name = ?, original_name = ?, content_type = ?, byte_size = ?, updated_by = ?,
				    updated_at = now()
				where id = ?
				""", stored.storedFileName(), stored.originalFileName(), stored.contentType(), stored.byteSize(), actorId(), id);
		viewCopies.requestAfterCommit(stored.storedFileName());
		audit.record("SITE_MATERIAL_FILE_CHANGED", ENTITY, id);
		return find(id);
	}

	@Transactional
	public StaffMaterial publish(UUID id) {
		requirePublish();
		Row row = lock(id);
		if (row.storedName() == null) {
			throw LmsErrors.refuse("noPdf");
		}
		jdbc.update("""
				update site_materials set status = 'PUBLISHED', published_at = coalesce(published_at, now()), updated_by = ?,
				    updated_at = now()
				where id = ?
				""", actorId(), id);
		audit.record("SITE_MATERIAL_PUBLISHED", ENTITY, id);
		return find(id);
	}

	@Transactional
	public StaffMaterial hide(UUID id) {
		requirePublish();
		Row row = lock(id);
		if (!"PUBLISHED".equals(row.status())) {
			throw LmsErrors.refuse("notPublished");
		}
		jdbc.update("update site_materials set status = 'HIDDEN', updated_by = ?, updated_at = now() where id = ?", actorId(), id);
		audit.record("SITE_MATERIAL_HIDDEN", ENTITY, id);
		return find(id);
	}

	@Transactional
	public void delete(UUID id) {
		requirePublish();
		Row row = lock(id);
		jdbc.update("update site_materials set deleted_at = now(), updated_by = ?, updated_at = now() where id = ?", actorId(), id);
		if (row.storedName() != null) {
			fileStorage.commitReplacement(null, row.storedName());
		}
		audit.record("SITE_MATERIAL_DELETED", ENTITY, id);
	}

	/** The new order of the materials: every live material once. */
	@Transactional
	public List<StaffMaterial> order(Order order) {
		requirePublish();
		List<UUID> ids = order == null || order.ids() == null ? List.of() : order.ids();
		List<UUID> current = jdbc.queryForList("select id from site_materials where deleted_at is null for update", UUID.class);
		Set<UUID> requested = new HashSet<>(ids);
		if (ids.size() != current.size() || requested.size() != ids.size() || !requested.equals(new HashSet<>(current))) {
			throw validation("ids", "List every material once, in the new order.");
		}
		for (int i = 0; i < ids.size(); i++) {
			jdbc.update("update site_materials set position = ? where id = ?", i, ids.get(i));
		}
		audit.record("SITE_MATERIAL_ORDER_CHANGED", ENTITY, null);
		return list(null, null);
	}

	/** The PDF of any live material, for the editor's preview. */
	@Transactional(readOnly = true)
	public OpenPdf openFile(UUID id) {
		requireEdit();
		Row row = lock0(id);
		if (row.storedName() == null) {
			throw notFound();
		}
		return open(row.storedName(), row.originalName(), false);
	}

	/** A PDF's bytes, ready for {@code FileResponses}. */
	public record OpenPdf(InputStream body, long byteSize, String fileName) {
	}

	/** Opens the stored file. {@code forViewing} swaps in the smaller viewing copy when there is one. */
	OpenPdf open(String storedName, String fileName, boolean forViewing) {
		Path path = fileStorage.resolve(storedName);
		if (!Files.exists(path)) {
			throw notFound();
		}
		try {
			Path served = forViewing ? viewCopies.forViewing(path) : path;
			return new OpenPdf(Files.newInputStream(served), Files.size(served), fileName == null ? "material.pdf" : fileName);
		}
		catch (IOException exception) {
			throw notFound();
		}
	}

	// ---------------------------------------------------------------------------------------------------------------

	private record Row(String status, String storedName, String originalName) {
	}

	private record Clean(UUID topicId, String titleEn, String titleBn, String descriptionEn, String descriptionBn) {
	}

	private Row lock(UUID id) {
		return row(id, " for update");
	}

	private Row lock0(UUID id) {
		return row(id, "");
	}

	private Row row(UUID id, String suffix) {
		List<Row> rows = jdbc.query("select status, stored_name, original_name from site_materials where id = ? and deleted_at is null"
				+ suffix, (rs, i) -> new Row(rs.getString(1), rs.getString(2), rs.getString(3)), id);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	private StaffMaterial find(UUID id) {
		List<StaffMaterial> rows = jdbc.query(SELECT + " where m.id = ? and m.deleted_at is null", MaterialStaffService::material, id);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	private Clean clean(MaterialInput input) {
		if (input == null) {
			throw validation("titleEn", "This is required.");
		}
		UUID topicId = input.topicId();
		if (topicId != null) {
			Boolean ok = jdbc.queryForObject("select exists (select 1 from site_material_topics where id = ? and deleted_at is null)",
					Boolean.class, topicId);
			if (!Boolean.TRUE.equals(ok)) {
				throw validation("topicId", "Choose a topic from the list.");
			}
		}
		return new Clean(topicId, text(input.titleEn(), "titleEn", MAX_TITLE, true), text(input.titleBn(), "titleBn", MAX_TITLE, true),
				text(input.descriptionEn(), "descriptionEn", MAX_DESCRIPTION, false),
				text(input.descriptionBn(), "descriptionBn", MAX_DESCRIPTION, false));
	}

	private void requireEdit() {
		if (!permissions.has(Permissions.SITE_NOTICE_EDIT)) {
			throw denied();
		}
	}

	private void requirePublish() {
		if (!permissions.has(Permissions.SITE_NOTICE_PUBLISH)) {
			throw denied();
		}
	}

	private void requireFor(String status) {
		if ("DRAFT".equals(status)) {
			requireEdit();
		}
		else {
			requirePublish();
		}
	}

	private static StaffMaterial material(ResultSet rs, int row) throws SQLException {
		long size = rs.getLong("byte_size");
		Long byteSize = rs.wasNull() ? null : size;
		return new StaffMaterial(rs.getObject("id", UUID.class), rs.getObject("topic_id", UUID.class), rs.getString("title_en"),
				rs.getString("title_bn"), rs.getString("description_en"), rs.getString("description_bn"),
				rs.getString("stored_name") != null, rs.getString("original_name"), byteSize, rs.getString("status"),
				rs.getInt("position"), instant(rs, "published_at"), instant(rs, "created_at"), instant(rs, "updated_at"));
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		var value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

}
