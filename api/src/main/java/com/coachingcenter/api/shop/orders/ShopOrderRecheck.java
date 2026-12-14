package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.coachingcenter.api.exams.LiveExamPaymentGateway;
import com.coachingcenter.api.shop.ShopSwitch;

/**
 * Asks SSLCommerz about bookstore payments that stayed PENDING: the buyer closed the page and the IPN did not come. The same rule as the
 * course orders: payments from the last 24 hours, not checked in the last 10 minutes, at most five unanswered checks each.
 */
@Component
class ShopOrderRecheck {

	static final int MAX_ATTEMPTS = 5;

	private static final Logger log = LoggerFactory.getLogger(ShopOrderRecheck.class);

	private final JdbcTemplate jdbc;

	private final ShopOrderTx tx;

	private final ObjectProvider<LiveExamPaymentGateway> gateways;

	private final ShopSwitch shopSwitch;

	private final Clock clock;

	private final ConcurrentHashMap<String, Integer> attempts = new ConcurrentHashMap<>();

	ShopOrderRecheck(JdbcTemplate jdbc, ShopOrderTx tx, ObjectProvider<LiveExamPaymentGateway> gateways, ShopSwitch shopSwitch,
			Clock clock) {
		this.jdbc = jdbc;
		this.tx = tx;
		this.gateways = gateways;
		this.shopSwitch = shopSwitch;
		this.clock = clock;
	}

	@Scheduled(fixedDelay = 10, initialDelay = 10, timeUnit = TimeUnit.MINUTES)
	public void recheck() {
		if (!shopSwitch.isEnabled()) {
			return;
		}
		sweep(clock.instant());
	}

	void sweep(Instant now) {
		LiveExamPaymentGateway gateway = gateways.getIfAvailable();
		if (gateway == null) {
			return;
		}
		List<Pending> pending = jdbc.query("""
				select tran_id, amount from shop_payments
				where status = 'PENDING' and created_at between ? and ?
				""", (rs, rowNum) -> new Pending(rs.getString("tran_id"), rs.getBigDecimal("amount")),
				Timestamp.from(now.minus(Duration.ofHours(24))), Timestamp.from(now.minus(Duration.ofMinutes(10))));
		for (Pending payment : pending) {
			consider(gateway, payment, now);
		}
	}

	private void consider(LiveExamPaymentGateway gateway, Pending payment, Instant now) {
		String tranId = payment.tranId();
		if (attempts.getOrDefault(tranId, 0) >= MAX_ATTEMPTS) {
			return;
		}
		try {
			LiveExamPaymentGateway.Lookup lookup = gateway.lookup(tranId, payment.amount(), ShopOrderTx.BDT);
			switch (lookup.kind()) {
				case UNREACHABLE -> {
				}
				case NONE -> attempts.merge(tranId, 1, Integer::sum);
				case FAILED -> {
					tx.mark(tranId, "FAILED", now);
					attempts.remove(tranId);
				}
				case CANCELLED -> {
					tx.mark(tranId, "CANCELLED", now);
					attempts.remove(tranId);
				}
				case PAID -> confirm(gateway, payment, lookup.valId(), now);
			}
		}
		catch (RuntimeException exception) {
			log.warn("sslcommerz recheck failed bookstore tranId={} error={}", tranId, exception.getClass().getSimpleName());
		}
	}

	private void confirm(LiveExamPaymentGateway gateway, Pending payment, String valId, Instant now) {
		LiveExamPaymentGateway.Verification verification = gateway.verify(payment.tranId(), valId, payment.amount(), ShopOrderTx.BDT);
		if (verification.outcome() == LiveExamPaymentGateway.Verification.Outcome.UNREACHABLE) {
			return;
		}
		tx.complete(payment.tranId(), verification, now);
		attempts.remove(payment.tranId());
	}

	private record Pending(String tranId, BigDecimal amount) {
	}

}
