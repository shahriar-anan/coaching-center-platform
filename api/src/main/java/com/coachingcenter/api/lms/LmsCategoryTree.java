package com.coachingcenter.api.lms;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * The course category tree (V113): a category, every live category under it at any depth, and the titles on the way up. A category
 * only ever sits under a live parent, and a loop is refused when a parent is set, so the walks end.
 */
@Component
public class LmsCategoryTree {

	private final JdbcTemplate jdbc;

	public LmsCategoryTree(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	/** The category and every live category under it, at any depth. An unknown id gives just itself. */
	public Set<UUID> branch(UUID id) {
		Set<UUID> found = new LinkedHashSet<>();
		Deque<UUID> pending = new ArrayDeque<>();
		pending.add(id);
		while (!pending.isEmpty()) {
			UUID current = pending.poll();
			if (found.add(current)) {
				pending.addAll(jdbc.queryForList("select id from lms_categories where parent_id = ? and deleted_at is null", UUID.class,
						current));
			}
		}
		return found;
	}

	/** The titles from the top root down to the category itself (English), for a label such as "Law › Bar exam". Empty when unknown. */
	public List<String> pathTitles(UUID id) {
		List<String> titles = new ArrayList<>();
		Set<UUID> seen = new HashSet<>();
		UUID current = id;
		while (current != null && seen.add(current)) {
			List<Object[]> rows = jdbc.query("select title_en, parent_id from lms_categories where id = ?",
					(rs, n) -> new Object[] { rs.getString("title_en"), rs.getObject("parent_id", UUID.class) }, current);
			if (rows.isEmpty()) {
				break;
			}
			titles.add(0, (String) rows.get(0)[0]);
			current = (UUID) rows.get(0)[1];
		}
		return titles;
	}

}
