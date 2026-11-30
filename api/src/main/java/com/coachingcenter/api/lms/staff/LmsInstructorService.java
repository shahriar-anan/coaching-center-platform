package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffSupport.name;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.notFound;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.validation;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.lms.LmsErrors;

/**
 * Instructor display profiles (plan section 11, the course instructors page). A profile may link a staff Instructor account, who then
 * answers the Q&A of the courses it is set on. Profiles are not deleted: an archived one is simply left out.
 */
@Service
public class LmsInstructorService {

	private static final String VIEW_SQL = """
			select i.id, i.name_en, i.name_bn, i.bio_en, i.bio_bn, i.photo_stored_name, i.user_id,
			       coalesce(ap.full_name, u.email) as user_name
			from lms_instructors i
			left join users u on u.id = i.user_id
			left join admin_profiles ap on ap.user_id = i.user_id
			""";

	private final JdbcTemplate jdbc;

	private final LmsUploadService uploads;

	private final AuditRecorder audit;

	public LmsInstructorService(JdbcTemplate jdbc, LmsUploadService uploads, AuditRecorder audit) {
		this.jdbc = jdbc;
		this.uploads = uploads;
		this.audit = audit;
	}

	@Transactional(readOnly = true)
	public List<InstructorView> list() {
		return jdbc.query(VIEW_SQL + " where i.archived_at is null order by i.name_en", LmsInstructorService::row);
	}

	@Transactional
	public InstructorView create(InstructorInput input) {
		Fields fields = fields(input);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into lms_instructors (id, name_en, name_bn, bio_en, bio_bn, photo_stored_name, user_id)
				values (?, ?, ?, ?, ?, ?, ?)
				""", id, fields.nameEn(), fields.nameBn(), fields.bioEn(), fields.bioBn(), fields.photo(), fields.userId());
		audit.record(LmsStaffAudit.INSTRUCTOR_CREATED, LmsStaffAudit.INSTRUCTOR, id);
		return find(id);
	}

	@Transactional
	public InstructorView update(UUID id, InstructorInput input) {
		Fields fields = fields(input);
		int changed = jdbc.update("""
				update lms_instructors
				set name_en = ?, name_bn = ?, bio_en = ?, bio_bn = ?, photo_stored_name = ?, user_id = ?, updated_at = now()
				where id = ? and archived_at is null
				""", fields.nameEn(), fields.nameBn(), fields.bioEn(), fields.bioBn(), fields.photo(), fields.userId(), id);
		if (changed == 0) {
			throw notFound();
		}
		audit.record(LmsStaffAudit.INSTRUCTOR_UPDATED, LmsStaffAudit.INSTRUCTOR, id);
		return find(id);
	}

	/** The active staff Instructor accounts, for the picker that links a profile to an account. */
	@Transactional(readOnly = true)
	public List<AccountView> accounts() {
		return jdbc.query("""
				select u.id, coalesce(ap.full_name, u.email, '') as name
				from users u
				left join admin_profiles ap on ap.user_id = u.id
				where u.role = 'INSTRUCTOR' and u.status = 'ACTIVE' and u.deleted_at is null
				order by name
				""", (rs, rowNum) -> new AccountView(rs.getObject("id", UUID.class), rs.getString("name")));
	}

	/** Checks the fields of a profile and resolves its photo and its account. */
	private Fields fields(InstructorInput input) {
		InstructorInput given = input == null ? new InstructorInput(null, null, null, null, null, null) : input;
		String nameEn = name(given.nameEn(), "nameEn");
		String nameBn = name(given.nameBn(), "nameBn");
		if (nameEn == null || nameBn == null) {
			throw LmsErrors.refuse("nameRequired");
		}
		String photo = uploads.imageStoredName(given.photoUrl(), "photoUrl");
		UUID userId = given.userId();
		if (userId != null) {
			Integer accounts = jdbc.queryForObject("""
					select count(*) from users
					where id = ? and role = 'INSTRUCTOR' and status = 'ACTIVE' and deleted_at is null
					""", Integer.class, userId);
			if (accounts == null || accounts == 0) {
				throw validation("userId", "Choose an active instructor account.");
			}
		}
		return new Fields(nameEn, nameBn, text(given.bioEn()), text(given.bioBn()), photo, userId);
	}

	private InstructorView find(UUID id) {
		List<InstructorView> rows = jdbc.query(VIEW_SQL + " where i.id = ? and i.archived_at is null", LmsInstructorService::row, id);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	private static String text(String value) {
		return value == null ? "" : value.trim();
	}

	private static InstructorView row(ResultSet rs, int rowNum) throws SQLException {
		String photo = rs.getString("photo_stored_name");
		return new InstructorView(rs.getObject("id", UUID.class), rs.getString("name_en"), rs.getString("name_bn"),
				rs.getString("bio_en"), rs.getString("bio_bn"), LmsUploadService.publicUrl(photo), rs.getObject("user_id", UUID.class),
				rs.getString("user_name"));
	}

	/** An instructor profile as the staff screens and the course editor read it (types.ts {@code LmsInstructor}). */
	public record InstructorView(UUID id, String nameEn, String nameBn, String bioEn, String bioBn, String photoUrl, UUID userId,
			String userName) {
	}

	/** The body of create and update. The photo is the url the upload call returned; the account is a staff Instructor user. */
	public record InstructorInput(String nameEn, String nameBn, String bioEn, String bioBn, String photoUrl, UUID userId) {
	}

	/** A staff Instructor account, for the picker (types.ts {@code LmsStaffInstructorAccount}). */
	public record AccountView(UUID id, String name) {
	}

	private record Fields(String nameEn, String nameBn, String bioEn, String bioBn, String photo, UUID userId) {
	}

}
