package com.coachingcenter.api.exams;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ExamMailDelivery {

	static final int MAX_ATTEMPTS = 3;

	private static final Logger log = LoggerFactory.getLogger(ExamMailDelivery.class);

	private final ExamOutboundMailRepository mail;

	private final ExamMailTexts texts;

	private final ExamMailSender sender;

	private final Clock clock;

	private final long maxAgeMinutes;

	ExamMailDelivery(ExamOutboundMailRepository mail, ExamMailTexts texts, ExamMailSender sender, Clock clock,
			@Value("${app.exam-mail.max-age-minutes:30}") long maxAgeMinutes) {
		this.mail = mail;
		this.texts = texts;
		this.sender = sender;
		this.clock = clock;
		this.maxAgeMinutes = maxAgeMinutes;
	}

	/**
	 * Sends one pending mail. A mail still pending after the age limit is marked SKIPPED and never sent late (owner's rule,
	 * 3 Dec 2026). Its key stays used, so the same mail is never queued again. A refusal that stops sending returns STOP.
	 */
	@Transactional
	public Delivery deliverOne(UUID id) {
		ExamOutboundMail row = mail.lockById(id).orElse(null);
		if (row == null || !ExamOutboundMail.PENDING.equals(row.getStatus())) {
			return Delivery.of(Outcome.SKIPPED);
		}
		Instant now = clock.instant();
		if (row.getCreatedAt().isBefore(now.minus(Duration.ofMinutes(maxAgeMinutes)))) {
			row.setStatus(ExamOutboundMail.SKIPPED);
			row.setUpdatedAt(now);
			long ageMinutes = Duration.between(row.getCreatedAt(), now).toMinutes();
			log.info("exam mail expired id={} kind={} ageMinutes={}", row.getId(), row.getKind(), ageMinutes);
			return Delivery.of(Outcome.EXPIRED);
		}
		ExamMailTexts.Prepared prepared = texts.prepare(row, now);
		if (prepared == null) {
			row.setStatus(ExamOutboundMail.SKIPPED);
			row.setUpdatedAt(now);
			log.info("exam mail skipped id={} kind={}", row.getId(), row.getKind());
			return Delivery.of(Outcome.SKIPPED);
		}
		try {
			sender.send(prepared.to(), prepared.subject(), prepared.text(), prepared.html());
			row.setStatus(ExamOutboundMail.SENT);
			row.setUpdatedAt(now);
			return Delivery.of(Outcome.SENT);
		}
		catch (RuntimeException exception) {
			int attempts = row.getAttemptCount() + 1;
			row.setAttemptCount(attempts);
			if (attempts >= MAX_ATTEMPTS) {
				row.setStatus(ExamOutboundMail.FAILED);
			}
			row.setUpdatedAt(now);
			log.warn("exam mail send failed id={} attempt={} error={}", row.getId(), attempts,
					exception.getClass().getSimpleName());
			if (exception instanceof MailRefusedException refused && refused.stopsSending()) {
				return new Delivery(Outcome.STOP, refused.smtpCode());
			}
			return Delivery.of(Outcome.FAILED);
		}
	}

	/** What happened to one row. */
	enum Outcome {
		SENT, SKIPPED, EXPIRED, FAILED, STOP
	}

	/** The outcome, and for STOP the SMTP code that stopped the round (code only, never the provider text). */
	record Delivery(Outcome outcome, String smtpCode) {

		static Delivery of(Outcome outcome) {
			return new Delivery(outcome, null);
		}

	}

}
