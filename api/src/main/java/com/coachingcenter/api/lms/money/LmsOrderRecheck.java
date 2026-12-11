package com.coachingcenter.api.lms.money;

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
import com.coachingcenter.api.lms.LmsSwitch;

/**
 * Asks SSLCommerz about course orders that stayed INITIATED: the student closed the page and the IPN did not come. The same rule as the
 * exam orders' recheck: orders from the last 24 hours, not checked in the last 10 minutes, at most five unanswered checks each.
 */
@Component
class LmsOrderRecheck {

	static final int MAX_ATTEMPTS = 5;

	private static final Logger log = LoggerFactory.getLogger(LmsOrderRecheck.class);

	private final JdbcTemplate jdbc;

	private final LmsOrderTx tx;

	private final ObjectProvider<LiveExamPaymentGateway> gateways;

	private final LmsSwitch lmsSwitch;

	private final Clock clock;

	private final ConcurrentHashMap<String, Integer> attempts = new ConcurrentHashMap<>();

	private final LmsPackageOrderTx packageTx;

	LmsOrderRecheck(JdbcTemplate jdbc, LmsOrderTx tx, LmsPackageOrderTx packageTx, ObjectProvider<LiveExamPaymentGateway> gateways,
			LmsSwitch lmsSwitch, Clock clock) {
		this.jdbc = jdbc;
		this.tx = tx;
		this.packageTx = packageTx;
		this.gateways = gateways;
		this.lmsSwitch = lmsSwitch;
		this.clock = clock;
	}

	@Scheduled(fixedDelay = 10, initialDelay = 10, timeUnit = TimeUnit.MINUTES)
	public void recheck() {
		if (!lmsSwitch.isEnabled()) {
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
				select tran_id, amount from lms_orders
				where status = 'INITIATED' and created_at between ? and ?
				""", (rs, rowNum) -> new Pending(rs.getString("tran_id"), rs.getBigDecimal("amount"), false),
				Timestamp.from(now.minus(Duration.ofHours(24))), Timestamp.from(now.minus(Duration.ofMinutes(10))));
		for (Pending order : pending) {
			consider(gateway, order);
		}
		// Package orders: the same rule, their own table and paid step.
		List<Pending> packages = jdbc.query("""
				select tran_id, amount from lms_package_orders
				where status = 'INITIATED' and created_at between ? and ?
				""", (rs, rowNum) -> new Pending(rs.getString("tran_id"), rs.getBigDecimal("amount"), true),
				Timestamp.from(now.minus(Duration.ofHours(24))), Timestamp.from(now.minus(Duration.ofMinutes(10))));
		for (Pending order : packages) {
			consider(gateway, order);
		}
	}

	private void consider(LiveExamPaymentGateway gateway, Pending order) {
		String tranId = order.tranId();
		if (attempts.getOrDefault(tranId, 0) >= MAX_ATTEMPTS) {
			return;
		}
		try {
			LiveExamPaymentGateway.Lookup lookup = gateway.lookup(tranId, order.amount(), LmsOrderTx.BDT);
			switch (lookup.kind()) {
				case UNREACHABLE -> {
				}
				case NONE -> attempts.merge(tranId, 1, Integer::sum);
				case FAILED -> {
					mark(order, "FAILED");
					attempts.remove(tranId);
				}
				case CANCELLED -> {
					mark(order, "CANCELLED");
					attempts.remove(tranId);
				}
				case PAID -> confirm(gateway, order, lookup.valId());
			}
		}
		catch (RuntimeException exception) {
			log.warn("sslcommerz recheck failed course tranId={} error={}", tranId, exception.getClass().getSimpleName());
		}
	}

	private void confirm(LiveExamPaymentGateway gateway, Pending order, String valId) {
		LiveExamPaymentGateway.Verification verification = gateway.verify(order.tranId(), valId, order.amount(), LmsOrderTx.BDT);
		if (verification.outcome() == LiveExamPaymentGateway.Verification.Outcome.UNREACHABLE) {
			return;
		}
		if (order.isPackage()) {
			packageTx.complete(order.tranId(), verification);
		}
		else {
			tx.complete(order.tranId(), verification);
		}
		attempts.remove(order.tranId());
	}

	private void mark(Pending order, String status) {
		if (order.isPackage()) {
			packageTx.mark(order.tranId(), status);
		}
		else {
			tx.mark(order.tranId(), status);
		}
	}

	private record Pending(String tranId, BigDecimal amount, boolean isPackage) {
	}

}
