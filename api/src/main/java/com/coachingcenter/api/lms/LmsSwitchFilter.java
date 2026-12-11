package com.coachingcenter.api.lms;

import java.io.IOException;
import java.util.List;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import com.coachingcenter.api.common.error.ApiError;
import com.coachingcenter.api.common.error.ApiErrorHttpWriter;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.common.web.RequestIds;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Answers 404 for every course route while {@link LmsSwitch} is off, as {@code OfflineAdmissionSwitchFilter} does. It runs before the
 * security chain, so a signed-out caller gets the same 404 and the routes do not reveal that they exist.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
public class LmsSwitchFilter extends OncePerRequestFilter {

	private static final List<String> ROUTES = List.of("/api/v1/lms", "/api/v1/me/lms", "/api/v1/staff/lms",
			"/api/v1/course-orders", "/api/v1/course-package-orders", "/api/v1/me/favourites/courses", "/api/v1/public/lms");

	private final LmsSwitch lmsSwitch;

	private final ApiErrorHttpWriter errors;

	public LmsSwitchFilter(LmsSwitch lmsSwitch, ApiErrorHttpWriter errors) {
		this.lmsSwitch = lmsSwitch;
		this.errors = errors;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (lmsSwitch.isEnabled() || !isCourseRoute(request)) {
			chain.doFilter(request, response);
			return;
		}
		errors.write(response, HttpServletResponse.SC_NOT_FOUND,
				ApiError.of(ErrorCode.RESOURCE_NOT_FOUND, "Resource not found.", RequestIds.current(request)));
	}

	/** The route itself or anything under it. Preflight requests pass, so CORS is answered as before. */
	private static boolean isCourseRoute(HttpServletRequest request) {
		if (HttpMethod.OPTIONS.matches(request.getMethod())) {
			return false;
		}
		String path = request.getRequestURI();
		return ROUTES.stream().anyMatch(route -> path.equals(route) || path.startsWith(route + "/"));
	}

}
