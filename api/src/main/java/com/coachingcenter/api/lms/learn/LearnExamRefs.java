package com.coachingcenter.api.lms.learn;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.lms.LmsExamRef;

/**
 * Refreshes the exam of an exam item from the exam itself (plan section 5): the titles, the type, the live window and, for a package,
 * how many exams it holds. The course draft keeps the copy it was saved with; a deleted exam keeps that copy.
 */
@Component
public class LearnExamRefs {

	private final JdbcTemplate jdbc;

	public LearnExamRefs(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	@Transactional(readOnly = true)
	public LmsExamRef refresh(LmsExamRef ref) {
		if (ref == null || ref.id() == null) {
			return ref;
		}
		if ("PACKAGE".equals(ref.scope())) {
			List<LmsExamRef> rows = jdbc.query("""
					select m.title_en, m.title_bn,
					  (select count(*) from live_exam_package_exams p join live_exams e on e.id = p.exam_id
					    where p.module_id = m.id and p.removed_at is null and e.deleted_at is null and e.status = 'PUBLISHED') as exam_count
					from live_exam_modules m where m.id = ? and m.deleted_at is null
					""", (rs, rowNum) -> new LmsExamRef(ref.id(), "PACKAGE", rs.getString("title_en"), rs.getString("title_bn"), null,
							null, null, rs.getInt("exam_count")), ref.id());
			return rows.isEmpty() ? ref : rows.get(0);
		}
		List<LmsExamRef> rows = jdbc.query("""
				select title_en, title_bn, exam_type, live_at, ends_at from live_exams where id = ? and deleted_at is null
				""", (rs, rowNum) -> new LmsExamRef(ref.id(), "EXAM", rs.getString("title_en"), rs.getString("title_bn"),
						rs.getString("exam_type"), instant(rs.getTimestamp("live_at")), instant(rs.getTimestamp("ends_at")), null),
				ref.id());
		return rows.isEmpty() ? ref : rows.get(0);
	}

	private static Instant instant(Timestamp timestamp) {
		return timestamp == null ? null : timestamp.toInstant();
	}

}
