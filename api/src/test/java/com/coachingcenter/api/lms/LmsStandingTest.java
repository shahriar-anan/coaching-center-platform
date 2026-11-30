package com.coachingcenter.api.lms;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

/** The course money rules (plan section 7), checked against the same cases as {@code money.ts}. Plain unit tests, no database. */
class LmsStandingTest {

	private static final LocalDate TODAY = LocalDate.of(2026, 11, 25);

	private static final Instant NOW = Instant.parse("2026-11-25T06:00:00Z");

	private static BigDecimal money(String amount) {
		return new BigDecimal(amount);
	}

	private static LmsOptionPart partInDays(int seq, String amount, int dueDays) {
		return new LmsOptionPart(seq, money(amount), dueDays, null);
	}

	private static LmsOptionPart partOn(int seq, String amount, LocalDate dueDate) {
		return new LmsOptionPart(seq, money(amount), null, dueDate);
	}

	private static LmsOptionPart partNow(int seq, String amount) {
		return new LmsOptionPart(seq, money(amount), null, null);
	}

	private static LmsStanding.Part part(int seq, String amount, LocalDate dueOn) {
		return new LmsStanding.Part(seq, money(amount), dueOn);
	}

	private static LmsPaymentOption option(LmsOptionPart... parts) {
		return new LmsPaymentOption(UUID.randomUUID(), "Plan", "পরিকল্পনা", List.of(parts));
	}

	private static LmsStanding.Standing standing(List<LmsStanding.Part> parts, String paid, int grace, Instant accessEndsAt,
			boolean revoked, LocalDate today) {
		return LmsStanding.standing(parts, money(paid), grace, accessEndsAt, revoked, today, NOW);
	}

	@Test
	void theDiscountRemainderGoesOnTheLastPart() {
		LmsStanding.ResolvedOption resolved = LmsStanding.resolveOption(
				option(partNow(1, "333"), partInDays(2, "333", 30), partInDays(3, "334", 60)), 15, TODAY);

		assertThat(resolved.total()).isEqualByComparingTo("850");
		assertThat(resolved.listTotal()).isEqualByComparingTo("1000");
		assertThat(resolved.parts()).extracting(LmsStanding.Part::amount).usingComparatorForType(BigDecimal::compareTo,
				BigDecimal.class).containsExactly(money("283"), money("283"), money("284"));
		assertThat(resolved.parts().get(1).dueOn()).isEqualTo(TODAY.plusDays(30));
		assertThat(resolved.available()).isTrue();
	}

	@Test
	void fixedDatesAlreadyPastAreFoldedIntoTheFirstPayment() {
		LmsStanding.ResolvedOption resolved = LmsStanding.resolveOption(
				option(partNow(1, "500"), partOn(2, "300", LocalDate.of(2026, 11, 20)), partInDays(3, "400", 30)), null, TODAY);

		assertThat(resolved.parts()).hasSize(2);
		assertThat(resolved.parts().get(0)).isEqualTo(new LmsStanding.Part(1, money("800"), TODAY));
		assertThat(resolved.parts().get(1)).isEqualTo(new LmsStanding.Part(2, money("400"), TODAY.plusDays(30)));
		assertThat(resolved.total()).isEqualByComparingTo("1200");
	}

	@Test
	void anOptionWhoseLaterDatesHaveAllPassedIsNotOffered() {
		LmsStanding.ResolvedOption resolved = LmsStanding.resolveOption(
				option(partNow(1, "500"), partOn(2, "300", LocalDate.of(2026, 11, 20))), null, TODAY);

		assertThat(resolved.available()).isFalse();
		assertThat(resolved.parts()).hasSize(1);
	}

	@Test
	void noDiscountKeepsTheListAmounts() {
		assertThat(LmsStanding.discounted(money("1000"), null)).isEqualByComparingTo("1000");
		assertThat(LmsStanding.discounted(money("1000"), 0)).isEqualByComparingTo("1000");
		assertThat(LmsStanding.discounted(money("1000"), 10)).isEqualByComparingTo("900");
	}

	@Test
	void aDiscountIsActiveOnlyWhilePositiveAndNotEnded() {
		assertThat(LmsStanding.discountActive(null, null, NOW)).isFalse();
		assertThat(LmsStanding.discountActive(0, null, NOW)).isFalse();
		assertThat(LmsStanding.discountActive(10, Instant.parse("2026-11-01T00:00:00Z"), NOW)).isFalse();
		assertThat(LmsStanding.discountActive(10, null, NOW)).isTrue();
		assertThat(LmsStanding.discountActive(10, Instant.parse("2026-12-01T00:00:00Z"), NOW)).isTrue();
	}

	@Test
	void lockDayIsTheDueDayPlusTheGraceDaysPlusOne() {
		List<LmsStanding.Part> parts = List.of(part(1, "500", LocalDate.of(2026, 11, 1)),
				part(2, "500", LocalDate.of(2026, 12, 1)));

		LmsStanding.Standing overdueInGrace = standing(parts, "0", 3, null, false, LocalDate.of(2026, 11, 4));
		assertThat(overdueInGrace.status()).isEqualTo(LmsEnrolmentStatus.OVERDUE);
		assertThat(overdueInGrace.locksOn()).isEqualTo(LocalDate.of(2026, 11, 5));
		assertThat(overdueInGrace.nextDue().seq()).isEqualTo(1);

		LmsStanding.Standing locked = standing(parts, "0", 3, null, false, LocalDate.of(2026, 11, 5));
		assertThat(locked.status()).isEqualTo(LmsEnrolmentStatus.LOCKED);
	}

	@Test
	void aPartPaidInPartIsOverdueAndItsStateSaysSo() {
		LmsStanding.Standing standing = standing(List.of(part(1, "500", LocalDate.of(2026, 11, 20))), "200", 10, null, false,
				TODAY);

		assertThat(standing.status()).isEqualTo(LmsEnrolmentStatus.OVERDUE);
		assertThat(standing.instalments().get(0).paid()).isEqualByComparingTo("200");
		assertThat(standing.instalments().get(0).state()).isEqualTo(LmsInstalmentState.OVERDUE);
		assertThat(standing.due()).isEqualByComparingTo("300");
	}

	@Test
	void dueSoonAndDueTodayAreShownOnTheInstalment() {
		LmsStanding.Standing soon = standing(List.of(part(1, "500", LocalDate.of(2026, 11, 27))), "0", 3, null, false, TODAY);
		assertThat(soon.status()).isEqualTo(LmsEnrolmentStatus.DUE_SOON);
		assertThat(soon.instalments().get(0).state()).isEqualTo(LmsInstalmentState.DUE_SOON);

		LmsStanding.Standing today = standing(List.of(part(1, "500", TODAY)), "0", 3, null, false, TODAY);
		assertThat(today.instalments().get(0).state()).isEqualTo(LmsInstalmentState.DUE);
	}

	@Test
	void aFarOffPartIsActiveAndUpcoming() {
		LmsStanding.Standing standing = standing(List.of(part(1, "500", LocalDate.of(2026, 12, 20))), "0", 3, null, false,
				TODAY);

		assertThat(standing.status()).isEqualTo(LmsEnrolmentStatus.ACTIVE);
		assertThat(standing.instalments().get(0).state()).isEqualTo(LmsInstalmentState.UPCOMING);
		assertThat(standing.locksOn()).isEqualTo(LocalDate.of(2026, 12, 24));
	}

	@Test
	void aFullyPaidEnrolmentIsCompleted() {
		LmsStanding.Standing standing = standing(List.of(part(1, "500", LocalDate.of(2026, 11, 1)),
				part(2, "500", LocalDate.of(2026, 12, 1))), "1000", 3, null, false, TODAY);

		assertThat(standing.status()).isEqualTo(LmsEnrolmentStatus.COMPLETED);
		assertThat(standing.due()).isEqualByComparingTo("0");
		assertThat(standing.nextDue()).isNull();
		assertThat(standing.locksOn()).isNull();
		assertThat(standing.instalments()).extracting(LmsStanding.InstalmentView::state).containsOnly(LmsInstalmentState.PAID);
	}

	@Test
	void anEndedAccessWinsOverCompleted() {
		LmsStanding.Standing standing = standing(List.of(part(1, "500", LocalDate.of(2026, 11, 1))), "500", 3,
				Instant.parse("2026-11-24T00:00:00Z"), false, TODAY);

		assertThat(standing.status()).isEqualTo(LmsEnrolmentStatus.ENDED);
	}

	@Test
	void aRevokedEnrolmentIsRevokedWhateverElse() {
		LmsStanding.Standing standing = standing(List.of(part(1, "500", LocalDate.of(2026, 11, 1))), "0", 3, null, true, TODAY);

		assertThat(standing.status()).isEqualTo(LmsEnrolmentStatus.REVOKED);
	}

	@Test
	void theOptionsThatRunPastAnAccessEndAreFound() {
		LmsPaymentOption far = option(partInDays(1, "500", 0), partInDays(2, "500", 90));
		LmsPaymentOption near = option(partInDays(1, "500", 0), partInDays(2, "500", 10));
		LmsAccessRule fixed = new LmsAccessRule(LmsAccessKind.FIXED_DATE, LocalDate.of(2027, 2, 1), null);

		assertThat(LmsStanding.optionsPastAccess(List.of(far, near), fixed, TODAY)).containsExactly(far.id());

		LmsAccessRule days = new LmsAccessRule(LmsAccessKind.DAYS, null, 60);
		assertThat(LmsStanding.optionsPastAccess(List.of(far, near), days, TODAY)).containsExactly(far.id());

		LmsAccessRule none = new LmsAccessRule(LmsAccessKind.NONE, null, null);
		assertThat(LmsStanding.optionsPastAccess(List.of(far, near), none, TODAY)).isEmpty();
	}

	@Test
	void theFirstPartsStoredDaysDoNotCountAgainstTheAccessEnd() {
		LmsPaymentOption option = option(partInDays(1, "500", 400), partInDays(2, "500", 10));

		assertThat(LmsStanding.optionsPastAccess(List.of(option), new LmsAccessRule(LmsAccessKind.DAYS, null, 60), TODAY)).isEmpty();
	}

	@Test
	void theAccessEndDayFollowsTheRule() {
		assertThat(LmsStanding.accessEndDay(new LmsAccessRule(LmsAccessKind.FIXED_DATE, LocalDate.of(2027, 1, 31), null),
				TODAY)).isEqualTo(LocalDate.of(2027, 1, 31));
		assertThat(LmsStanding.accessEndDay(new LmsAccessRule(LmsAccessKind.DAYS, null, 30), LocalDate.of(2026, 11, 1)))
			.isEqualTo(LocalDate.of(2026, 11, 30));
		assertThat(LmsStanding.accessEndDay(new LmsAccessRule(LmsAccessKind.NONE, null, null), TODAY)).isNull();
	}

	@Test
	void theEndOfADhakaDayIsItsNextMidnightInDhaka() {
		assertThat(LmsStanding.endOfDhakaDay(TODAY)).isEqualTo(Instant.parse("2026-11-25T18:00:00Z"));
	}

	@Test
	void todayIsTheDhakaDayNotTheUtcDay() {
		Clock clock = Clock.fixed(Instant.parse("2026-11-24T19:00:00Z"), ZoneOffset.UTC);
		assertThat(LmsStanding.dhakaToday(clock)).isEqualTo(LocalDate.of(2026, 11, 25));
	}

	@Test
	void onlyAnEnrolmentThatOpensPaidItemsOpensThem() {
		assertThat(LmsStanding.opensPaidItems(LmsEnrolmentStatus.COMPLETED)).isTrue();
		assertThat(LmsStanding.opensPaidItems(LmsEnrolmentStatus.ACTIVE)).isTrue();
		assertThat(LmsStanding.opensPaidItems(LmsEnrolmentStatus.DUE_SOON)).isTrue();
		assertThat(LmsStanding.opensPaidItems(LmsEnrolmentStatus.OVERDUE)).isTrue();
		assertThat(LmsStanding.opensPaidItems(LmsEnrolmentStatus.LOCKED)).isFalse();
		assertThat(LmsStanding.opensPaidItems(LmsEnrolmentStatus.ENDED)).isFalse();
		assertThat(LmsStanding.opensPaidItems(LmsEnrolmentStatus.REVOKED)).isFalse();
	}

}
