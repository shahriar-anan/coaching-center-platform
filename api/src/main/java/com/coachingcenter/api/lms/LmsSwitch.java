package com.coachingcenter.api.lms;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The online courses switch ({@code app.courses.enabled}, env {@code COURSES_ENABLED}). Off by default: while it is off every course
 * route answers 404 ({@link LmsSwitchFilter}) and the course jobs do nothing (contracts section 5).
 */
@Component
public class LmsSwitch {

	private final boolean enabled;

	public LmsSwitch(@Value("${app.courses.enabled:false}") boolean enabled) {
		this.enabled = enabled;
	}

	public boolean isEnabled() {
		return enabled;
	}

}
