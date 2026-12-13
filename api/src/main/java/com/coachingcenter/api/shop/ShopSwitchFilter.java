package com.coachingcenter.api.shop;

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

/** Answers 404 for every bookstore route while {@link ShopSwitch} is off, as {@code LmsSwitchFilter} does for courses. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
public class ShopSwitchFilter extends OncePerRequestFilter {

	private static final List<String> ROUTES = List.of("/api/v1/public/shop", "/api/v1/shop", "/api/v1/staff/shop");

	private final ShopSwitch shopSwitch;

	private final ApiErrorHttpWriter errors;

	public ShopSwitchFilter(ShopSwitch shopSwitch, ApiErrorHttpWriter errors) {
		this.shopSwitch = shopSwitch;
		this.errors = errors;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (shopSwitch.isEnabled() || !isShopRoute(request)) {
			chain.doFilter(request, response);
			return;
		}
		errors.write(response, HttpServletResponse.SC_NOT_FOUND,
				ApiError.of(ErrorCode.RESOURCE_NOT_FOUND, "Resource not found.", RequestIds.current(request)));
	}

	/** The route itself or anything under it. Preflight requests pass, so CORS is answered as before. */
	private static boolean isShopRoute(HttpServletRequest request) {
		if (HttpMethod.OPTIONS.matches(request.getMethod())) {
			return false;
		}
		String path = request.getRequestURI();
		return ROUTES.stream().anyMatch(route -> path.equals(route) || path.startsWith(route + "/"));
	}

}
