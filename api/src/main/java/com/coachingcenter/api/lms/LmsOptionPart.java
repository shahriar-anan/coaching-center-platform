package com.coachingcenter.api.lms;

import java.math.BigDecimal;
import java.time.LocalDate;

/** One part of an instalment option: due a number of days after purchase, or on a fixed day. Part 1 is paid at checkout. */
public record LmsOptionPart(int seq, BigDecimal amount, Integer dueDays, LocalDate dueDate) {
}
