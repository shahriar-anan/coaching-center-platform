package com.coachingcenter.api.auth.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.web.SecurityFilterChain;

import com.coachingcenter.api.auth.JwtAuthenticationFilter;
import com.coachingcenter.api.common.error.ApiError;
import com.coachingcenter.api.common.error.ApiErrorHttpWriter;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.common.web.RequestIds;

@Configuration
public class SecurityConfig {

	@Bean
	SecurityFilterChain securityFilterChain(HttpSecurity http, ApiErrorHttpWriter errors, JwtAuthenticationFilter jwt)
			throws Exception {
		http.csrf(AbstractHttpConfigurer::disable)
			.cors(Customizer.withDefaults())
			.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
			.httpBasic(AbstractHttpConfigurer::disable)
			.formLogin(AbstractHttpConfigurer::disable)
			.addFilterBefore(jwt, org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter.class)
			.exceptionHandling(handling -> handling
				.authenticationEntryPoint((request, response, authException) -> errors.write(response,
						HttpStatus.UNAUTHORIZED.value(),
						ApiError.of(ErrorCode.UNAUTHENTICATED, "Authentication is required.", RequestIds.current(request))))
				.accessDeniedHandler((request, response, accessDeniedException) -> errors.write(response,
						HttpStatus.FORBIDDEN.value(),
						ApiError.of(ErrorCode.ACCESS_DENIED, "Access is denied.", RequestIds.current(request)))))
			.authorizeHttpRequests(auth -> auth
				.requestMatchers("/v3/api-docs", "/v3/api-docs/**", "/swagger-ui.html", "/swagger-ui/**").permitAll()
				.requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/auth/register", "/api/v1/auth/activate",
						"/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/forgot-password",
						"/api/v1/auth/reset-password", "/api/v1/auth/verify-email", "/api/v1/auth/verify-email/resend")
				.permitAll()
				.requestMatchers(org.springframework.http.HttpMethod.GET, "/api/v1/auth/google",
						"/api/v1/auth/google/callback", "/api/v1/auth/session")
				.permitAll()
				.requestMatchers(org.springframework.http.HttpMethod.GET, "/api/v1/public/**").permitAll()
				// The public application (no account, plan section 5): start, the form, the photo and the submit. Behind the switch.
				.requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/public/offline-applications",
						"/api/v1/public/offline-applications/**")
				.permitAll()
				.requestMatchers(org.springframework.http.HttpMethod.PUT, "/api/v1/public/offline-applications/**").permitAll()
				// Blog likes: anyone may like or unlike a post (the browser id and a per-address limit keep the count honest).
				.requestMatchers(org.springframework.http.HttpMethod.PUT, "/api/v1/public/blog/posts/*/like").permitAll()
				.requestMatchers(org.springframework.http.HttpMethod.DELETE, "/api/v1/public/blog/posts/*/like").permitAll()
				.requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/public/blog/posts/*/view").permitAll()
				// Anonymous browser failure reports (the PDF viewer): logged, never stored, limited per address.
				.requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/public/client-events").permitAll()
				// Online courses: the public catalogue and course pages, read signed out too (contracts section 3). Behind the switch.
				.requestMatchers(org.springframework.http.HttpMethod.GET, "/api/v1/lms/categories", "/api/v1/lms/courses",
						"/api/v1/lms/courses/*", "/api/v1/lms/courses/*/reviews", "/api/v1/lms/courses/*/routine.pdf",
						"/api/v1/lms/packages", "/api/v1/lms/packages/*")
				.permitAll()
				// Course order callbacks from SSLCommerz, as the exam order callbacks below.
				.requestMatchers(org.springframework.http.HttpMethod.GET, "/api/v1/course-orders/*/return",
						"/api/v1/course-package-orders/*/return")
				.permitAll()
				.requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/course-orders/*/return",
						"/api/v1/course-orders/*/ipn", "/api/v1/course-package-orders/*/return",
						"/api/v1/course-package-orders/*/ipn")
				.permitAll()
				// Bookstore: the cart quote is public, and the order callbacks from SSLCommerz. Behind the switch.
				.requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/public/shop/quote").permitAll()
				.requestMatchers(org.springframework.http.HttpMethod.GET, "/api/v1/shop/orders/*/return").permitAll()
				.requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/shop/orders/*/return",
						"/api/v1/shop/orders/*/ipn")
				.permitAll()
				.requestMatchers(org.springframework.http.HttpMethod.GET, "/api/v1/live-exam-orders/*/return").permitAll()
				.requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/live-exam-orders/*/return",
						"/api/v1/live-exam-orders/*/ipn")
				.permitAll()
				.anyRequest()
				.authenticated());
		return http.build();
	}

	@Bean
	UserDetailsService userDetailsService() {
		return username -> {
			throw new UsernameNotFoundException("User not found.");
		};
	}

}
