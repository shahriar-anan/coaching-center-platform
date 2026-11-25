package com.coachingcenter.api.lms.community;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.lms.LmsDrafts;

/**
 * The checks every community route shares: who is signed in, the permission of a staff route, and the course scope of an
 * Instructor (contracts section 4: an Instructor answers and reads only the courses they are linked to in the live draft).
 */
@Component
class LmsCommunityGuard {

	private final NamedParameterJdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final PermissionChecker permissions;

	LmsCommunityGuard(org.springframework.jdbc.core.JdbcTemplate jdbc, LmsDrafts drafts, PermissionChecker permissions) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.drafts = drafts;
		this.permissions = permissions;
	}

	/** The signed-in caller, or 401 when there is none. */
	static CurrentActor actor() {
		var authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication != null && authentication.getPrincipal() instanceof CurrentActor actor) {
			return actor;
		}
		throw new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, "Authentication is required.");
	}

	/** A student route: the caller must be a student, or 403. */
	static void requireStudent(CurrentActor actor) {
		if (actor.role() != Role.STUDENT) {
			throw forbidden();
		}
	}

	/** A staff route: the caller needs the permission, or 403. */
	void require(String permission) {
		if (!permissions.has(permission)) {
			throw forbidden();
		}
	}

	/** True for everyone but an Instructor, and for an Instructor whose staff record is linked to the course's live draft. */
	@Transactional(readOnly = true)
	public boolean canSeeCourse(CurrentActor actor, UUID courseId) {
		if (actor.role() != Role.INSTRUCTOR) {
			return true;
		}
		List<UUID> linked = drafts.liveOptional(courseId).map(draft -> draft.instructorIds()).orElse(List.of());
		if (linked == null || linked.isEmpty()) {
			return false;
		}
		List<UUID> mine = jdbc.queryForList("select id from lms_instructors where user_id = :user", new MapSqlParameterSource("user",
				actor.userId()), UUID.class);
		return mine.stream().anyMatch(linked::contains);
	}

	/** The user accounts of a course's live instructors that have one (for staff notifications). */
	@Transactional(readOnly = true)
	public List<UUID> instructorUsers(UUID courseId) {
		List<UUID> linked = drafts.liveOptional(courseId).map(draft -> draft.instructorIds()).orElse(List.of());
		if (linked == null || linked.isEmpty()) {
			return List.of();
		}
		return jdbc.queryForList("select user_id from lms_instructors where id in (:ids) and user_id is not null",
				new MapSqlParameterSource("ids", linked), UUID.class);
	}

	static ApiException forbidden() {
		return new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
	}

}
