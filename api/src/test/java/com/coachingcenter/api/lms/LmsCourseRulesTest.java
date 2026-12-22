package com.coachingcenter.api.lms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.lms.staff.LmsDraftChecks;

/** The course discount rules and the instalment order (plan F2 and F3). Plain unit tests, no database. */
class LmsCourseRulesTest {

	private static final Instant NOW = Instant.parse("2026-11-20T06:00:00Z");

	private static final LocalDate TODAY = LocalDate.of(2026, 11, 20);

	@Test
	void aTakaAmountTakesThatAmountOffTheFullPrice() {
		assertThat(LmsStanding.discounted(new BigDecimal("12000"), null, new BigDecimal("2000"))).isEqualByComparingTo("10000");
	}

	@Test
	void withoutAnAmountThePercentRuleIsUnchanged() {
		assertThat(LmsStanding.discounted(new BigDecimal("12000"), 10, null)).isEqualByComparingTo("10800");
		assertThat(LmsStanding.discounted(new BigDecimal("12000"), null, null)).isEqualByComparingTo("12000");
	}

	@Test
	void theAmountWinsIfBothAreGiven() {
		assertThat(LmsStanding.discounted(new BigDecimal("12000"), 10, new BigDecimal("2000"))).isEqualByComparingTo("10000");
	}

	@Test
	void anAmountIsOnWhileItIsSetAndNotEnded() {
		assertThat(LmsStanding.discountActive(null, new BigDecimal("2000"), null, NOW)).isTrue();
		assertThat(LmsStanding.discountActive(null, new BigDecimal("2000"), Instant.parse("2027-01-01T00:00:00Z"), NOW)).isTrue();
		assertThat(LmsStanding.discountActive(null, new BigDecimal("2000"), Instant.parse("2026-11-01T00:00:00Z"), NOW)).isFalse();
		assertThat(LmsStanding.discountActive(null, null, null, NOW)).isFalse();
		assertThat(LmsStanding.discountActive(null, BigDecimal.ZERO, null, NOW)).isFalse();
	}

	@Test
	void theShownPercentOfAnAmountIsItsShareOfThePriceAtLeastOne() {
		assertThat(LmsStanding.shownPercent(null, new BigDecimal("2000"), new BigDecimal("12000"), new BigDecimal("10000")))
			.isEqualTo(17);
		assertThat(LmsStanding.shownPercent(null, new BigDecimal("1"), new BigDecimal("12000"), new BigDecimal("11999")))
			.isEqualTo(1);
		assertThat(LmsStanding.shownPercent(10, null, new BigDecimal("12000"), new BigDecimal("10800"))).isEqualTo(10);
	}

	@Test
	void aLaterPartNotAfterTheOneBeforeIsRefused() {
		List<LmsOptionPart> parts = List.of(new LmsOptionPart(1, BigDecimal.ONE, 0, null), new LmsOptionPart(2, BigDecimal.ONE, 30, null),
				new LmsOptionPart(3, BigDecimal.ONE, 30, null));

		assertThatThrownBy(() -> LmsDraftChecks.requireInstalmentOrder(parts, TODAY))
			.isInstanceOf(ApiException.class)
			.hasMessage("courses.errors.partOrder");
	}

	@Test
	void increasingDaysPassTheOrderCheck() {
		List<LmsOptionPart> parts = List.of(new LmsOptionPart(1, BigDecimal.ONE, 0, null), new LmsOptionPart(2, BigDecimal.ONE, 30, null),
				new LmsOptionPart(3, BigDecimal.ONE, 60, null));

		assertThatCode(() -> LmsDraftChecks.requireInstalmentOrder(parts, TODAY)).doesNotThrowAnyException();
	}

	@Test
	void theSecondPartIsNotComparedWithTheFirst() {
		List<LmsOptionPart> parts = List.of(new LmsOptionPart(1, BigDecimal.ONE, 0, null),
				new LmsOptionPart(2, BigDecimal.ONE, null, LocalDate.of(2026, 11, 13)),
				new LmsOptionPart(3, BigDecimal.ONE, null, LocalDate.of(2026, 11, 27)));

		assertThatCode(() -> LmsDraftChecks.requireInstalmentOrder(parts, TODAY)).doesNotThrowAnyException();
	}

}
