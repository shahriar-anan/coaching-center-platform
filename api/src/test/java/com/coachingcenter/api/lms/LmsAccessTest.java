package com.coachingcenter.api.lms;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

/** The item states of plan section 6 ({@code itemState} in the preview store). Plain unit tests, no database. */
class LmsAccessTest {

	private static final Instant NOW = Instant.parse("2026-11-25T06:00:00Z");

	private static final LocalDate TODAY = LocalDate.of(2026, 11, 25);

	private static LmsItemDraft item(boolean free, Instant availableFrom) {
		return new LmsItemDraft(UUID.randomUUID(), LmsItemKind.CLASS, "Class", "ক্লাস", free, availableFrom, "YOUTUBE", null,
				null, 10, true, "", "", null, null, List.of());
	}

	private static LmsStanding.Standing standing(LmsEnrolmentStatus status) {
		return new LmsStanding.Standing(BigDecimal.ZERO, BigDecimal.ZERO, status, List.of(), null, null);
	}

	@Test
	void aDatedItemNotYetOpenIsSoonForEveryone() {
		LmsItemDraft later = item(true, NOW.plusSeconds(3600));
		assertThat(LmsAccess.itemState(later, null, false, NOW)).isEqualTo(LmsItemState.SOON);
		assertThat(LmsAccess.itemState(later, standing(LmsEnrolmentStatus.ACTIVE), true, NOW)).isEqualTo(LmsItemState.SOON);
	}

	@Test
	void aFreeItemIsOpenForASignedInStudentAndSignInForAnyoneElse() {
		assertThat(LmsAccess.itemState(item(true, null), null, true, NOW)).isEqualTo(LmsItemState.OPEN);
		assertThat(LmsAccess.itemState(item(true, null), null, false, NOW)).isEqualTo(LmsItemState.SIGN_IN);
	}

	@Test
	void aPaidItemWithoutAnEnrolmentIsBuy() {
		assertThat(LmsAccess.itemState(item(false, null), null, true, NOW)).isEqualTo(LmsItemState.BUY);
		assertThat(LmsAccess.itemState(item(false, null), null, false, NOW)).isEqualTo(LmsItemState.BUY);
	}

	@Test
	void anEnrolmentThatOpensPaidItemsOpensThem() {
		for (LmsEnrolmentStatus status : List.of(LmsEnrolmentStatus.COMPLETED, LmsEnrolmentStatus.ACTIVE,
				LmsEnrolmentStatus.DUE_SOON, LmsEnrolmentStatus.OVERDUE)) {
			assertThat(LmsAccess.itemState(item(false, null), standing(status), true, NOW)).as(status.name())
				.isEqualTo(LmsItemState.OPEN);
		}
	}

	@Test
	void aLockedEnrolmentIsOverdueAndAnEndedOneIsEnded() {
		assertThat(LmsAccess.itemState(item(false, null), standing(LmsEnrolmentStatus.LOCKED), true, NOW))
			.isEqualTo(LmsItemState.OVERDUE);
		assertThat(LmsAccess.itemState(item(false, null), standing(LmsEnrolmentStatus.ENDED), true, NOW))
			.isEqualTo(LmsItemState.ENDED);
	}

	@Test
	void aRevokedEnrolmentIsBuy() {
		assertThat(LmsAccess.itemState(item(false, null), standing(LmsEnrolmentStatus.REVOKED), true, NOW))
			.isEqualTo(LmsItemState.BUY);
	}

	@Test
	void aDueSoonStandingStillOpensTheItems() {
		LmsStanding.Standing standing = LmsStanding.standing(
				List.of(new LmsStanding.Part(1, new BigDecimal("500"), TODAY.plusDays(1))), BigDecimal.ZERO, 3, null, false,
				TODAY, NOW);
		assertThat(standing.status()).isEqualTo(LmsEnrolmentStatus.DUE_SOON);
		assertThat(LmsAccess.itemState(item(false, null), standing, true, NOW)).isEqualTo(LmsItemState.OPEN);
	}

}
