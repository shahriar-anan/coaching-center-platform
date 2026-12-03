package com.coachingcenter.api.lms.money;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.common.config.AppProperties;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

import jakarta.servlet.http.HttpServletRequest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Course orders (contracts section 3, money and access). The student's routes need the STUDENT role; the SSLCommerz callbacks are
 * anonymous (their security rules and CORS entries are added with the switch, not here).
 */
@RestController
public class LmsOrderController {

	/** The path of the result page on the website; the course id and the tran id follow it. */
	static final String RESULT_PATH = "/courses/%s/checkout/result";

	private final LmsOrderService orders;

	private final AppProperties properties;

	private final ObjectMapper json;

	public LmsOrderController(LmsOrderService orders, AppProperties properties, ObjectMapper json) {
		this.orders = orders;
		this.properties = properties;
		this.json = json;
	}

	@PostMapping("/api/v1/lms/orders")
	public ResponseEntity<LmsOrderStarted> initiate(@RequestBody JsonNode body) {
		UUID studentId = studentId();
		return ResponseEntity.status(HttpStatus.CREATED).body(orders.initiate(studentId, readRequest(body)));
	}

	@GetMapping("/api/v1/lms/orders/{tranId}")
	public LmsOrderResult get(@PathVariable String tranId) {
		return orders.get(tranId, studentId());
	}

	/** The browser comes back from SSLCommerz: the order is settled as far as the answer allows, then the result page opens. */
	@RequestMapping(method = { RequestMethod.GET, RequestMethod.POST }, path = "/api/v1/course-orders/{tranId}/return")
	public ResponseEntity<Void> returned(@PathVariable String tranId, HttpServletRequest request) throws IOException {
		Notice notice = notice(request);
		LmsOrderResult result = orders.returned(tranId, notice.tranId(), notice.valId());
		return ResponseEntity.status(HttpStatus.FOUND)
			.cacheControl(CacheControl.noStore())
			.location(resultPage(result.courseId(), tranId))
			.build();
	}

	/** SSLCommerz's server call for the payment. */
	@PostMapping("/api/v1/course-orders/{tranId}/ipn")
	public LmsOrderResult ipn(@PathVariable String tranId, HttpServletRequest request) throws IOException {
		Notice notice = notice(request);
		return orders.ipn(tranId, notice.tranId(), notice.valId());
	}

	/** The order as the request names it. A missing or unknown field is a validation error. */
	static LmsOrderRequest readRequest(JsonNode body) {
		if (body == null || !body.isObject()) {
			throw validationFailed();
		}
		UUID courseId = uuid(body, "courseId");
		String purpose = present(body, "purpose") ? body.get("purpose").asText() : null;
		UUID optionId = present(body, "optionId") ? uuid(body, "optionId") : null;
		String phone = present(body, "phone") ? body.get("phone").asText() : null;
		return new LmsOrderRequest(courseId, purpose, optionId, phone);
	}

	private static UUID uuid(JsonNode body, String field) {
		if (!present(body, field)) {
			throw validationFailed();
		}
		try {
			return UUID.fromString(body.get(field).asText().trim());
		}
		catch (IllegalArgumentException exception) {
			throw validationFailed();
		}
	}

	private static boolean present(JsonNode body, String field) {
		return body.has(field) && !body.get(field).isNull() && !body.get(field).asText().isBlank();
	}

	/** The tran id and validation id of a callback: the form fields, or the JSON body when SSLCommerz sends one. */
	private Notice notice(HttpServletRequest request) throws IOException {
		String tranId = request.getParameter("tran_id");
		String valId = request.getParameter("val_id");
		String contentType = request.getContentType();
		if (contentType != null && contentType.contains("json") && request.getContentLength() != 0) {
			JsonNode body = json.readTree(request.getInputStream());
			if (body != null && body.isObject()) {
				tranId = first(tranId, body, "tran_id");
				valId = first(valId, body, "val_id");
			}
		}
		return new Notice(tranId, valId);
	}

	private URI resultPage(UUID courseId, String tranId) {
		String origin = websiteOrigin();
		if (origin == null) {
			throw new ApiException(ErrorCode.PAYMENT_GATEWAY_UNAVAILABLE, HttpStatus.SERVICE_UNAVAILABLE,
					"The payment gateway is unavailable.");
		}
		return URI.create(origin + String.format(RESULT_PATH, courseId) + "?tran="
				+ URLEncoder.encode(tranId, StandardCharsets.UTF_8));
	}

	private String websiteOrigin() {
		if (properties.cors() == null || properties.cors().allowedOrigins() == null
				|| properties.cors().allowedOrigins().isEmpty()) {
			return null;
		}
		String origin = properties.cors().allowedOrigins().get(0);
		if (origin == null || origin.isBlank()) {
			return null;
		}
		String trimmed = origin.trim();
		while (trimmed.endsWith("/")) {
			trimmed = trimmed.substring(0, trimmed.length() - 1);
		}
		return trimmed;
	}

	private static String first(String current, JsonNode body, String field) {
		if (current != null && !current.isBlank()) {
			return current;
		}
		if (!body.has(field) || body.get(field).isNull()) {
			return current;
		}
		String value = body.get(field).asText();
		return value.isBlank() ? current : value;
	}

	/** The signed-in student. Staff get 403; no one signed in gets 401. */
	static UUID studentId() {
		var authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication != null && authentication.getPrincipal() instanceof CurrentActor actor) {
			if (actor.role() != Role.STUDENT) {
				throw new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
			}
			return actor.userId();
		}
		throw new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, "Authentication is required.");
	}

	private static ApiException validationFailed() {
		return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
	}

	private record Notice(String tranId, String valId) {
	}

}
