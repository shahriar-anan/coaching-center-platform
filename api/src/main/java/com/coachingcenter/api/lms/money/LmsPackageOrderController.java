package com.coachingcenter.api.lms.money;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.common.config.AppProperties;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

import jakarta.servlet.http.HttpServletRequest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Course package orders. The student's routes need the STUDENT role; the SSLCommerz callbacks are anonymous (their security rules and
 * CORS entries sit beside the course orders' ones).
 */
@RestController
public class LmsPackageOrderController {

	/** The path of the result page on the website; the package id and the tran id follow it. */
	static final String RESULT_PATH = "/courses/packages/%s/checkout/result";

	private final LmsPackageOrderService orders;

	private final AppProperties properties;

	private final ObjectMapper json;

	public LmsPackageOrderController(LmsPackageOrderService orders, AppProperties properties, ObjectMapper json) {
		this.orders = orders;
		this.properties = properties;
		this.json = json;
	}

	/** Body: {@code packageId}, and {@code phone} when the account has no mobile number yet. */
	@PostMapping("/api/v1/lms/package-orders")
	public ResponseEntity<LmsOrderStarted> initiate(@RequestBody JsonNode body) {
		UUID studentId = LmsOrderController.studentId();
		if (body == null || !body.isObject() || !body.has("packageId") || body.get("packageId").isNull()) {
			throw validationFailed();
		}
		UUID packageId;
		try {
			packageId = UUID.fromString(body.get("packageId").asText().trim());
		}
		catch (IllegalArgumentException exception) {
			throw validationFailed();
		}
		String phone = body.has("phone") && !body.get("phone").isNull() && !body.get("phone").asText().isBlank()
				? body.get("phone").asText() : null;
		return ResponseEntity.status(HttpStatus.CREATED).body(orders.initiate(studentId, packageId, phone));
	}

	@GetMapping("/api/v1/lms/package-orders/{tranId}")
	public LmsPackageOrderService.Result get(@PathVariable String tranId) {
		return orders.get(tranId, LmsOrderController.studentId());
	}

	@RequestMapping(method = { RequestMethod.GET, RequestMethod.POST }, path = "/api/v1/course-package-orders/{tranId}/return")
	public ResponseEntity<Void> returned(@PathVariable String tranId, HttpServletRequest request) throws IOException {
		String[] notice = notice(request);
		LmsPackageOrderService.Result result = orders.returned(tranId, notice[0], notice[1]);
		return ResponseEntity.status(HttpStatus.FOUND)
			.cacheControl(CacheControl.noStore())
			.location(resultPage(result.packageId(), tranId))
			.build();
	}

	@PostMapping("/api/v1/course-package-orders/{tranId}/ipn")
	public LmsPackageOrderService.Result ipn(@PathVariable String tranId, HttpServletRequest request) throws IOException {
		String[] notice = notice(request);
		return orders.ipn(tranId, notice[0], notice[1]);
	}

	/** The tran id and validation id of a callback: the form fields, or the JSON body when SSLCommerz sends one. */
	private String[] notice(HttpServletRequest request) throws IOException {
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
		return new String[] { tranId, valId };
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

	private URI resultPage(UUID packageId, String tranId) {
		if (properties.cors() == null || properties.cors().allowedOrigins() == null
				|| properties.cors().allowedOrigins().isEmpty() || properties.cors().allowedOrigins().get(0) == null
				|| properties.cors().allowedOrigins().get(0).isBlank()) {
			throw new ApiException(ErrorCode.PAYMENT_GATEWAY_UNAVAILABLE, HttpStatus.SERVICE_UNAVAILABLE,
					"The payment gateway is unavailable.");
		}
		String origin = properties.cors().allowedOrigins().get(0).trim();
		while (origin.endsWith("/")) {
			origin = origin.substring(0, origin.length() - 1);
		}
		return URI.create(origin + String.format(RESULT_PATH, packageId) + "?tran="
				+ URLEncoder.encode(tranId, StandardCharsets.UTF_8));
	}

	private static ApiException validationFailed() {
		return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
	}

}
