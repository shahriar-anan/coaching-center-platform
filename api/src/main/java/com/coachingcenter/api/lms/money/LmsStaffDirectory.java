package com.coachingcenter.api.lms.money;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The lookups a grant page needs (contracts section 3): students by name or phone, and the offline batches with their admissions. */
@Service
public class LmsStaffDirectory {

	/** The most students one search returns. */
	static final int SEARCH_LIMIT = 20;

	private final JdbcTemplate jdbc;

	public LmsStaffDirectory(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	/**
	 * Students whose name or phone contains the text (two characters or more; dashes and spaces ignored in the phone). Shorter text finds
	 * nothing, as the preview does.
	 */
	@Transactional(readOnly = true)
	public List<StudentHit> students(String query) {
		String text = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
		if (text.length() < 2) {
			return List.of();
		}
		String digits = text.replaceAll("[-\\s]", "");
		return jdbc.query("""
				select u.id, u.phone, coalesce(p.full_name, '') as full_name
				from users u
				left join student_profiles p on p.user_id = u.id
				where u.role = 'STUDENT'
				  and (lower(coalesce(p.full_name, '')) like ? or replace(u.phone, '-', '') like ?)
				order by coalesce(p.full_name, u.phone)
				limit ?
				""", (rs, rowNum) -> {
					String name = rs.getString("full_name");
					String phone = rs.getString("phone");
					return new StudentHit(rs.getObject("id", UUID.class), name == null || name.isBlank() ? phone : name, phone);
				}, "%" + text + "%", "%" + digits + "%", SEARCH_LIMIT);
	}

	/** The offline batches, with the number of students whose admission is active (onboarded) in each. */
	@Transactional(readOnly = true)
	public List<BatchHit> batches() {
		return jdbc.query("""
				select b.id, b.name_en, b.name_bn,
				  (select count(distinct a.student_id) from offline_admissions a
				    where a.batch_id = b.id and a.status = 'ONBOARDED' and a.student_id is not null) as students
				from offline_batches b
				order by b.name_en
				""", (rs, rowNum) -> new BatchHit(rs.getObject("id", UUID.class), rs.getString("name_en"),
						rs.getString("name_bn"), rs.getInt("students")));
	}

	/** A student found by the search. */
	public record StudentHit(UUID id, String name, String phone) {
	}

	/** An offline batch and how many students it has. */
	public record BatchHit(UUID id, String nameEn, String nameBn, int students) {
	}

}
