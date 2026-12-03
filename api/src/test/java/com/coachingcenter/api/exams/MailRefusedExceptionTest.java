package com.coachingcenter.api.exams;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Which provider refusals stop the mail round. A refusal of one address does not; a quota, login or connection refusal does. */
class MailRefusedExceptionTest {

	@Test
	void quotaLoginAndConnectionCodesStopTheRound() {
		assertThat(new MailRefusedException("421", "").stopsSending()).isTrue();
		assertThat(new MailRefusedException("452", "").stopsSending()).isTrue();
		assertThat(new MailRefusedException("535", "").stopsSending()).isTrue();
		assertThat(new MailRefusedException("525", "").stopsSending()).isTrue();
	}

	@Test
	void aRefusedAddressDoesNotStopTheRound() {
		MailRefusedException refused = new MailRefusedException("550", "Recipient address rejected");
		assertThat(refused.stopsSending()).isFalse();
	}

	@Test
	void aQuotaMessageWithNoCodeStopsTheRound() {
		assertThat(new MailRefusedException("none", "Daily quota exceeded").stopsSending()).isTrue();
	}

	@Test
	void aCodeWrittenInTheResponseIsUsedWhenTheProviderGaveNone() {
		MailRefusedException refused = new MailRefusedException("none",
				"AuthenticationFailedException smtpCode=none 525 5.7.1 Unauthorized IP address");
		assertThat(refused.stopsSending()).isTrue();
		assertThat(refused.smtpCode()).isEqualTo("525");
		assertThat(refused.getMessage()).isEqualTo("Email was not accepted. smtpCode=525");
	}

	@Test
	void aRefusedAddressWrittenInTheResponseDoesNotStopTheRound() {
		MailRefusedException refused = new MailRefusedException("none", "SMTPAddressFailedException smtpCode=none 550 5.1.1 user unknown");
		assertThat(refused.smtpCode()).isEqualTo("550");
		assertThat(refused.stopsSending()).isFalse();
	}

	@Test
	void theMessageNeverCarriesTheSummary() {
		MailRefusedException refused = new MailRefusedException("535", "535 5.7.8 rejected s***@example.com");
		assertThat(refused.getMessage()).doesNotContain("example.com").doesNotContain("rejected");
		assertThat(refused.summary()).contains("rejected");
	}

}
