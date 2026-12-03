package com.coachingcenter.api.exams;

import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The provider refused an exam mail. A quota, login, IP or connection refusal stops the round (see {@link #stopsSending()}), so the
 * rest of the queue is left pending and the age limit decides it. The summary has addresses and secrets already masked; it is kept
 * in a field and never put in the message.
 */
public final class MailRefusedException extends RuntimeException {

	private static final Set<String> STOP_CODES = Set.of("421", "451", "452", "454", "525", "530", "534", "535");

	private static final Pattern ENHANCED_CODE = Pattern.compile("\\b(4\\d\\d|5\\d\\d) \\d\\.\\d\\.\\d");

	private static final Pattern STOP_TEXT = Pattern.compile(
			"quota|limit|\\brate\\b|authori[sz]|\\bIP\\b|connect|timed out|unknownhost|AuthenticationFailedException",
			Pattern.CASE_INSENSITIVE);

	private final String smtpCode;

	private final String summary;

	public MailRefusedException(String smtpCode, String summary) {
		super("Email was not accepted. smtpCode=" + resolveCode(smtpCode, summary));
		this.smtpCode = resolveCode(smtpCode, summary);
		this.summary = summary == null ? "" : summary;
	}

	/** The SMTP code, or "none". When the provider gave none, a code written in the response text (for example 525 5.7.1) is used. */
	public String smtpCode() {
		return smtpCode;
	}

	public String summary() {
		return summary;
	}

	/** True when the round must stop: a quota, login, IP or connection refusal. A refusal of one address (550) does not stop it. */
	public boolean stopsSending() {
		return STOP_CODES.contains(smtpCode) || STOP_TEXT.matcher(summary).find();
	}

	private static String resolveCode(String code, String summary) {
		if (code != null && !code.isBlank() && !"none".equals(code)) {
			return code;
		}
		Matcher matcher = ENHANCED_CODE.matcher(summary == null ? "" : summary);
		if (matcher.find()) {
			return matcher.group(1);
		}
		return code == null || code.isBlank() ? "none" : code;
	}

}
