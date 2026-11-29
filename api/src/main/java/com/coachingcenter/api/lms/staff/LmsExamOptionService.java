package com.coachingcenter.api.lms.staff;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.lms.LmsExamRef;

/**
 * The exams and packages an exam item can point at (contracts section 3): the published ones whose English or Bangla title holds the
 * search text. A package carries its exam count. At most {@link #LIMIT} come back, so the picker stays short. With a search the newest
 * come first (contracts 9.2); without one the list stays in title order.
 */
@Service
public class LmsExamOptionService {

	static final int LIMIT = 100;

	private static final String EXAMS = """
			select e.id, e.title_en, e.title_bn, e.exam_type, e.live_at, e.ends_at
			from live_exams e
			where e.status = 'PUBLISHED' and e.deleted_at is null
			  and (lower(e.title_en) like ? escape '\' or lower(e.title_bn) like ? escape '\')
			""";

	private static final String PACKAGES = """
			select m.id, m.title_en, m.title_bn,
			       (select count(*) from live_exam_package_exams pe where pe.module_id = m.id and pe.removed_at is null) as exam_count
			from live_exam_modules m
			where m.status = 'PUBLISHED' and m.deleted_at is null
			  and (lower(m.title_en) like ? escape '\' or lower(m.title_bn) like ? escape '\')
			""";

	private final JdbcTemplate jdbc;

	public LmsExamOptionService(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	@Transactional(readOnly = true)
	public List<LmsExamRef> options(String query) {
		String text = query == null ? "" : query.trim();
		boolean newest = !text.isEmpty();
		String pattern = "%" + escape(text.toLowerCase()) + "%";
		List<LmsExamRef> out = new java.util.ArrayList<>(jdbc.query(EXAMS + order("e", newest) + "limit ?", (rs, rowNum) -> new LmsExamRef(
				rs.getObject("id", UUID.class), "EXAM", rs.getString("title_en"), rs.getString("title_bn"),
				rs.getString("exam_type"), instant(rs.getTimestamp("live_at")), instant(rs.getTimestamp("ends_at")), null),
				pattern, pattern, LIMIT));
		out.addAll(jdbc.query(PACKAGES + order("m", newest) + "limit ?", (rs, rowNum) -> new LmsExamRef(rs.getObject("id", UUID.class),
				"PACKAGE", rs.getString("title_en"), rs.getString("title_bn"), null, null, null, rs.getInt("exam_count")),
				pattern, pattern, LIMIT));
		return out.size() > LIMIT ? out.subList(0, LIMIT) : out;
	}

	/** Newest first (by creation) for a search, title order otherwise. */
	private static String order(String alias, boolean newest) {
		return newest ? "order by " + alias + ".created_at desc, " + alias + ".title_en\n" : "order by " + alias + ".title_en\n";
	}

	/** The search text with the LIKE wildcards escaped, so a title with '%' or '_' matches itself. */
	static String escape(String text) {
		return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
	}

	private static java.time.Instant instant(java.sql.Timestamp timestamp) {
		return timestamp == null ? null : timestamp.toInstant();
	}

}
