package com.coachingcenter.api.lms;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

/**
 * The course money rules (plan sections 6 and 7): a port of {@code web/src/lib/api/lms/money.ts}. The same inputs give the same results.
 * Every function is pure; the day is a Dhaka calendar day, and an instant is UTC. Money is BDT as {@link BigDecimal}.
 */
public final class LmsStanding {

	/** The Dhaka zone: due dates and locks are Dhaka days (contracts section 1). */
	public static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	/** The days before a due day that show as DUE_SOON. */
	private static final int DUE_SOON_DAYS = 3;

	private LmsStanding() {
	}

	/** Today in Dhaka, from the application clock. */
	public static LocalDate dhakaToday(Clock clock) {
		return LocalDate.now(clock.withZone(DHAKA));
	}

	/** The Dhaka day of an instant. */
	public static LocalDate dhakaDay(Instant instant) {
		return LocalDate.ofInstant(instant, DHAKA);
	}

	public static LocalDate addDays(LocalDate day, int days) {
		return day.plusDays(days);
	}

	/** Whole days from {@code from} to {@code to}: positive when {@code to} is later. */
	public static long daysBetween(LocalDate from, LocalDate to) {
		return ChronoUnit.DAYS.between(from, to);
	}

	/** The instant a Dhaka day ends (the next midnight in Dhaka). Access to a FIXED_DATE ends then. */
	public static Instant endOfDhakaDay(LocalDate day) {
		return day.plusDays(1).atStartOfDay(DHAKA).toInstant();
	}

	/** A discount is in force: a positive percent, and not past its end. */
	public static boolean discountActive(Integer percent, Instant endsAt, Instant now) {
		return percent != null && percent > 0 && (endsAt == null || endsAt.isAfter(now));
	}

	/**
	 * The discounted amount, in whole taka (the TS rounds with {@code Math.round}, which is half up for the positive amounts here). No
	 * discount returns the amount as it is.
	 */
	public static BigDecimal discounted(BigDecimal amount, Integer percent) {
		if (percent == null || percent == 0) {
			return amount;
		}
		return amount.multiply(BigDecimal.valueOf(100L - percent)).divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP);
	}

	/**
	 * A course discount is in force: a percent or a taka amount is set, and it is not past its end. A course has one or the other
	 * (the checks refuse both), so either one turns the discount on.
	 */
	public static boolean discountActive(Integer percent, BigDecimal amount, Instant endsAt, Instant now) {
		boolean set = (percent != null && percent > 0) || (amount != null && amount.signum() > 0);
		return set && (endsAt == null || endsAt.isAfter(now));
	}

	/**
	 * The course price after its discount: a taka amount takes that amount off the price, otherwise the percent rule of
	 * {@link #discounted(BigDecimal, Integer)} applies. No discount returns the amount as it is.
	 */
	public static BigDecimal discounted(BigDecimal amount, Integer percent, BigDecimal off) {
		if (off != null) {
			return amount.subtract(off);
		}
		return discounted(amount, percent);
	}

	/**
	 * The percent a page shows for a course discount: the typed percent, or for a taka amount the share of the price it takes off,
	 * at least 1 (the view and the order show the percent next to the price). Null when no discount is in force.
	 */
	public static Integer shownPercent(Integer percent, BigDecimal off, BigDecimal price, BigDecimal effective) {
		if (off == null) {
			return percent;
		}
		BigDecimal share = price.subtract(effective).multiply(BigDecimal.valueOf(100)).divide(price, 0, RoundingMode.HALF_UP);
		return Math.max(1, share.intValue());
	}

	/**
	 * An option as a student buying today gets it (section 7): parts scaled by the discount (whole taka, the remainder on the last part),
	 * dates resolved, and the fixed dates already past added to the first payment. Unavailable when every later date has passed.
	 */
	public static ResolvedOption resolveOption(LmsPaymentOption option, Integer discountPercent, LocalDate today) {
		List<LmsOptionPart> sorted = option.parts().stream().sorted(Comparator.comparingInt(LmsOptionPart::seq)).toList();
		BigDecimal listTotal = sorted.stream().map(LmsOptionPart::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
		BigDecimal total = discounted(listTotal, discountPercent);
		List<BigDecimal> scaled = new ArrayList<>(sorted.stream().map(part -> discounted(part.amount(), discountPercent)).toList());
		if (!scaled.isEmpty()) {
			BigDecimal spread = BigDecimal.ZERO;
			for (int i = 0; i < scaled.size() - 1; i++) {
				spread = spread.add(scaled.get(i));
			}
			scaled.set(scaled.size() - 1, total.subtract(spread));
		}

		List<Part> resolved = new ArrayList<>();
		BigDecimal folded = BigDecimal.ZERO;
		for (int index = 0; index < sorted.size(); index++) {
			LmsOptionPart part = sorted.get(index);
			LocalDate dueOn = index == 0 ? today : partDue(part, today);
			if (index > 0 && !dueOn.isAfter(today)) {
				folded = folded.add(scaled.get(index));
				continue;
			}
			resolved.add(new Part(resolved.size() + 1, scaled.get(index), dueOn));
		}
		if (!resolved.isEmpty()) {
			Part first = resolved.get(0);
			resolved.set(0, new Part(first.seq(), first.amount().add(folded), first.dueOn()));
		}
		boolean available = sorted.size() < 2 || resolved.size() > 1;
		return new ResolvedOption(option.id(), option.labelEn(), option.labelBn(), total, listTotal, List.copyOf(resolved),
				available);
	}

	/** The last day of access for an enrolment started on {@code startDay}, or null for no end. */
	public static LocalDate accessEndDay(LmsAccessRule rule, LocalDate startDay) {
		if (rule.kind() == LmsAccessKind.FIXED_DATE) {
			return rule.endsOn();
		}
		if (rule.kind() == LmsAccessKind.DAYS && rule.days() != null) {
			return startDay.plusDays(rule.days() - 1L);
		}
		return null;
	}

	/**
	 * The options that run past the access end, checked on save (section 7, rule 3): the last due day, for a student buying on the last day
	 * the course is sold, or for DAYS, against the enrolment plus N days. Returns the ids of the options that break it.
	 */
	public static List<UUID> optionsPastAccess(List<LmsPaymentOption> options, LmsAccessRule rule, LocalDate today) {
		return options.stream()
			// The first part is paid at checkout, whatever days it carries, so only the later parts can run past the end.
			.filter(option -> option.parts().stream().sorted(Comparator.comparingInt(LmsOptionPart::seq)).skip(option.parts().size() > 1 ? 1 : 0)
				.anyMatch(part -> partPastAccess(part, rule, today)))
			.map(LmsPaymentOption::id)
			.toList();
	}

	private static boolean partPastAccess(LmsOptionPart part, LmsAccessRule rule, LocalDate today) {
		if (rule.kind() == LmsAccessKind.NONE) {
			return false;
		}
		if (rule.kind() == LmsAccessKind.DAYS) {
			int days = rule.days() == null ? 0 : rule.days();
			if (part.dueDays() != null) {
				return part.dueDays() >= days;
			}
			return part.dueDate() != null && daysBetween(today, part.dueDate()) >= days;
		}
		LocalDate end = rule.endsOn();
		if (end == null) {
			return false;
		}
		return partDue(part, today).isAfter(end);
	}

	/**
	 * Where an enrolment stands (section 6, rule 4). Payments fill the parts in order. Locked once the oldest part not fully paid is more
	 * than {@code graceDays} past its due day. Ended once the access end has passed. Revoked wins over everything.
	 */
	public static Standing standing(List<Part> parts, BigDecimal paid, int graceDays, Instant accessEndsAt, boolean revoked,
			LocalDate today, Instant now) {
		BigDecimal total = parts.stream().map(Part::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
		BigDecimal left = paid;
		NextDue nextDue = null;
		List<InstalmentView> instalments = new ArrayList<>();
		for (Part part : parts) {
			BigDecimal onPart = min(part.amount(), left).max(BigDecimal.ZERO);
			left = left.subtract(onPart);
			BigDecimal uncovered = part.amount().subtract(onPart);
			if (uncovered.signum() > 0 && nextDue == null) {
				nextDue = new NextDue(part.seq(), uncovered, part.dueOn());
			}
			instalments.add(new InstalmentView(part.seq(), part.amount(), part.dueOn(), onPart,
					instalmentState(uncovered, onPart, part.dueOn(), today)));
		}
		BigDecimal due = total.subtract(paid).max(BigDecimal.ZERO);
		LocalDate locksOn = nextDue == null ? null : addDays(nextDue.dueOn(), graceDays + 1);

		LmsEnrolmentStatus status;
		if (revoked) {
			status = LmsEnrolmentStatus.REVOKED;
		}
		else if (accessEndsAt != null && !accessEndsAt.isAfter(now)) {
			status = LmsEnrolmentStatus.ENDED;
		}
		else if (nextDue == null) {
			status = LmsEnrolmentStatus.COMPLETED;
		}
		else if (locksOn != null && !locksOn.isAfter(today)) {
			status = LmsEnrolmentStatus.LOCKED;
		}
		else if (nextDue.dueOn().isBefore(today)) {
			status = LmsEnrolmentStatus.OVERDUE;
		}
		else if (daysBetween(today, nextDue.dueOn()) <= DUE_SOON_DAYS) {
			status = LmsEnrolmentStatus.DUE_SOON;
		}
		else {
			status = LmsEnrolmentStatus.ACTIVE;
		}
		return new Standing(paid, due, status, List.copyOf(instalments), nextDue, locksOn);
	}

	/** True when the enrolment opens paid items. OVERDUE is still inside the grace days, so it stays open. */
	public static boolean opensPaidItems(LmsEnrolmentStatus status) {
		return status == LmsEnrolmentStatus.COMPLETED || status == LmsEnrolmentStatus.ACTIVE
				|| status == LmsEnrolmentStatus.DUE_SOON || status == LmsEnrolmentStatus.OVERDUE;
	}

	private static LocalDate partDue(LmsOptionPart part, LocalDate today) {
		if (part.dueDate() != null) {
			return part.dueDate();
		}
		return addDays(today, part.dueDays() == null ? 0 : part.dueDays());
	}

	private static LmsInstalmentState instalmentState(BigDecimal uncovered, BigDecimal onPart, LocalDate dueOn, LocalDate today) {
		if (uncovered.signum() == 0) {
			return LmsInstalmentState.PAID;
		}
		if (dueOn.isBefore(today)) {
			return LmsInstalmentState.OVERDUE;
		}
		if (dueOn.isEqual(today)) {
			return LmsInstalmentState.DUE;
		}
		if (daysBetween(today, dueOn) <= DUE_SOON_DAYS) {
			return LmsInstalmentState.DUE_SOON;
		}
		return onPart.signum() > 0 ? LmsInstalmentState.PART_PAID : LmsInstalmentState.UPCOMING;
	}

	private static BigDecimal min(BigDecimal a, BigDecimal b) {
		return a.compareTo(b) <= 0 ? a : b;
	}

	/** One part of an option or an enrolment: its number, amount and due day. */
	public record Part(int seq, BigDecimal amount, LocalDate dueOn) {
	}

	/** An option as a student would get it today (see {@link #resolveOption}). */
	public record ResolvedOption(UUID id, String labelEn, String labelBn, BigDecimal total, BigDecimal listTotal,
			List<Part> parts, boolean available) {
	}

	/** The oldest part not fully paid, and what is still owed on it. */
	public record NextDue(int seq, BigDecimal amount, LocalDate dueOn) {
	}

	/** One instalment of an enrolment, with what is paid on it and its state. */
	public record InstalmentView(int seq, BigDecimal amount, LocalDate dueOn, BigDecimal paid, LmsInstalmentState state) {
	}

	/** An enrolment's standing: money, status, instalments, and the next due part with its lock day (null when nothing is owed). */
	public record Standing(BigDecimal paid, BigDecimal due, LmsEnrolmentStatus status, List<InstalmentView> instalments,
			NextDue nextDue, LocalDate locksOn) {
	}

}
