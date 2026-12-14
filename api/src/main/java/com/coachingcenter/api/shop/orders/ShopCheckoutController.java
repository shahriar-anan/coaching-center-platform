package com.coachingcenter.api.shop.orders;

import java.io.IOException;
import java.net.URI;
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
 * The buyer's checkout, payments and cancel (contracts 3.2), and the SSLCommerz callbacks (anonymous, as the course callbacks). The
 * result page is the website's {@code /books/orders/<id>}, with the outcome in {@code payment}.
 */
@RestController
public class ShopCheckoutController {

	private final ShopCheckoutService checkout;

	private final AppProperties properties;

	private final ObjectMapper json;

	public ShopCheckoutController(ShopCheckoutService checkout, AppProperties properties, ObjectMapper json) {
		this.checkout = checkout;
		this.properties = properties;
		this.json = json;
	}

	@PostMapping("/api/v1/shop/orders")
	public ResponseEntity<ShopOrderStarted> checkout(@RequestBody ShopCheckoutRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(checkout.checkout(ShopStudent.id(), request));
	}

	@PostMapping("/api/v1/shop/orders/{id}/pay")
	public ShopOrderStarted pay(@PathVariable UUID id) {
		return checkout.pay(ShopStudent.id(), id);
	}

	@PostMapping("/api/v1/shop/orders/{id}/cancel")
	public ShopMyOrder cancel(@PathVariable UUID id) {
		return checkout.cancel(ShopStudent.id(), id);
	}

	/** The browser comes back from SSLCommerz: the payment is settled as far as the answer allows, then the order page opens. */
	@RequestMapping(method = { RequestMethod.GET, RequestMethod.POST }, path = "/api/v1/shop/orders/{tranId}/return")
	public ResponseEntity<Void> returned(@PathVariable String tranId, HttpServletRequest request) throws IOException {
		Notice notice = notice(request);
		ShopCheckoutService.Result result = checkout.returned(tranId, notice.tranId(), notice.valId());
		return ResponseEntity.status(HttpStatus.FOUND)
			.cacheControl(CacheControl.noStore())
			.location(resultPage(result))
			.build();
	}

	/** SSLCommerz's server call for the payment. */
	@PostMapping("/api/v1/shop/orders/{tranId}/ipn")
	public ResponseEntity<Void> ipn(@PathVariable String tranId, HttpServletRequest request) throws IOException {
		Notice notice = notice(request);
		checkout.ipn(tranId, notice.tranId(), notice.valId());
		return ResponseEntity.ok().build();
	}

	private URI resultPage(ShopCheckoutService.Result result) {
		String origin = websiteOrigin();
		if (origin == null) {
			throw new ApiException(ErrorCode.PAYMENT_GATEWAY_UNAVAILABLE, HttpStatus.SERVICE_UNAVAILABLE,
					"The payment gateway is unavailable.");
		}
		return URI.create(origin + "/books/orders/" + result.orderId() + "?payment=" + result.outcome());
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

	private record Notice(String tranId, String valId) {
	}

}
