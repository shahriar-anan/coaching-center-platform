package com.coachingcenter.api.shop.orders;

import java.time.Clock;
import java.time.Instant;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.coachingcenter.api.shop.ShopSwitch;

/** The bookstore job at 00:05 Dhaka: unpaid orders past their payment window become EXPIRED. */
@Component
class ShopOrderExpiry {

	private static final Logger log = LoggerFactory.getLogger(ShopOrderExpiry.class);

	private final ShopOrderTx tx;

	private final ShopSwitch shopSwitch;

	private final Clock clock;

	ShopOrderExpiry(ShopOrderTx tx, ShopSwitch shopSwitch, Clock clock) {
		this.tx = tx;
		this.shopSwitch = shopSwitch;
		this.clock = clock;
	}

	@Scheduled(cron = "0 5 0 * * *", zone = "Asia/Dhaka")
	public void daily() {
		if (!shopSwitch.isEnabled()) {
			return;
		}
		run(clock.instant());
	}

	/** One pass; returns how many orders expired. */
	int run(Instant now) {
		int closed = tx.expire(now);
		log.info("bookstore orders expired={}", closed);
		return closed;
	}

}
