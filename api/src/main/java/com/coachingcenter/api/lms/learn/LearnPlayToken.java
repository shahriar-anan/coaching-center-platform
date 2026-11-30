package com.coachingcenter.api.lms.learn;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

/**
 * The scrambled video id the play endpoint sends (plan section 8). A port of {@code web/src/lib/api/lms/play-token.ts}: XOR each
 * character code with the key (cycled), base64 the result, then reverse the string. Not encryption; the same steps decode it.
 */
public final class LearnPlayToken {

	private static final String KEY = "symam-lms";

	private LearnPlayToken() {
	}

	public static String encode(String videoId) {
		String encoded = Base64.getEncoder().encodeToString(xor(videoId).getBytes(StandardCharsets.ISO_8859_1));
		return new StringBuilder(encoded).reverse().toString();
	}

	public static String decode(String token) {
		String reversed = new StringBuilder(token).reverse().toString();
		return xor(new String(Base64.getDecoder().decode(reversed), StandardCharsets.ISO_8859_1));
	}

	private static String xor(String text) {
		StringBuilder out = new StringBuilder(text.length());
		for (int i = 0; i < text.length(); i++) {
			out.append((char) (text.charAt(i) ^ KEY.charAt(i % KEY.length())));
		}
		return out.toString();
	}

}
