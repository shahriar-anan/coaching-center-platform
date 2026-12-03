package com.coachingcenter.api.exams;

import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.common.config.AppProperties;
import com.coachingcenter.api.common.mail.EmailTemplates;
import com.coachingcenter.api.offline.OfflineFeeMails;
import com.coachingcenter.api.common.mail.MailContext;
import com.coachingcenter.api.common.mail.MailRecipient;
import com.coachingcenter.api.common.mail.RenderedEmail;
import com.coachingcenter.api.users.StudentProfile;
import com.coachingcenter.api.users.StudentProfileRepository;
import com.coachingcenter.api.users.User;
import com.coachingcenter.api.users.UserRepository;

@Component
class ExamMailTexts {

	static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(DHAKA);

	private static final Duration HOUR_OPEN = Duration.ofMinutes(70);

	private static final Duration HOUR_CLOSE = Duration.ofMinutes(15);

	private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH);

	private final JdbcTemplate jdbc;

	private final InstallmentPlanReader installments;

	private final OfflineFeeMails offlineFeeMails;

	private final LiveExamOrderRepository orders;

	private final LiveExamGrantRepository grants;

	private final LiveExamRepository exams;

	private final LiveExamModuleRepository modules;

	private final LiveExamCatalogVisibility visibility;

	private final UserRepository users;

	private final LiveExamAccess access;

	private final StudentProfileRepository profiles;

	private final MailContext context;

	ExamMailTexts(LiveExamOrderRepository orders, LiveExamGrantRepository grants, LiveExamRepository exams,
			LiveExamModuleRepository modules, LiveExamCatalogVisibility visibility, UserRepository users,
			LiveExamAccess access, StudentProfileRepository profiles, AppProperties properties,
			InstallmentPlanReader installments, OfflineFeeMails offlineFeeMails, JdbcTemplate jdbc) {
		this.jdbc = jdbc;
		this.installments = installments;
		this.offlineFeeMails = offlineFeeMails;
		this.orders = orders;
		this.grants = grants;
		this.exams = exams;
		this.modules = modules;
		this.visibility = visibility;
		this.users = users;
		this.access = access;
		this.profiles = profiles;
		this.context = MailContext.from(properties);
	}

	/**
	 * An offline admission mail (plan section 7): to the student's account email, which is used whether or not it is verified
	 * (C6). Its values come from the row's payload, so the text is what was true when the mail was written.
	 */
	private Prepared admission(ExamOutboundMail row) {
		User student = activeStudent(row.getUserId());
		if (student == null || student.getEmail() == null || student.getEmail().isBlank()) {
			return null;
		}
		String name = profiles.findById(student.getId()).map(StudentProfile::getFullName).orElse(null);
		MailRecipient to = new MailRecipient(student.getEmail(), name, Role.STUDENT);
		RenderedEmail mail = AdmissionMail.render(context, row.getKind(), to, AdmissionMail.parse(row.getPayload()));
		return mail == null ? null : new Prepared(to.email(), mail.subject(), mail.text(), mail.html());
	}

	Prepared prepare(ExamOutboundMail row, Instant now) {
		if (AdmissionMail.handles(row.getKind())) {
			return admission(row);
		}
		if (OfflineFeeMails.handles(row.getKind())) {
			OfflineFeeMails.Mail mail = offlineFeeMails.render(row.getKind(), row.getMessageKey(), row.getUserId());
			return mail == null ? null : new Prepared(mail.to(), mail.subject(), mail.text(), mail.html());
		}
		if (ExamOutboundMail.PAYMENT_RECEIPT.equals(row.getKind())) {
			return receipt(row);
		}
		if (ExamOutboundMail.PURCHASE_NOTICE.equals(row.getKind())) {
			return purchaseNotice(row);
		}
		if (ExamOutboundMail.INSTALLMENT_RECEIPT.equals(row.getKind())) {
			return installmentReceipt(row);
		}
		if (ExamOutboundMail.INSTALLMENT_DUE_SOON.equals(row.getKind()) || ExamOutboundMail.INSTALLMENT_OVERDUE.equals(row.getKind())) {
			return installmentReminder(row);
		}
		if (COURSE_MAIL_KINDS.contains(row.getKind())) {
			return courseMail(row);
		}
		if (ExamOutboundMail.EXAM_TIME.equals(row.getKind()) || ExamOutboundMail.HOUR_BEFORE.equals(row.getKind())) {
			return notice(row, now);
		}
		return null;
	}

	/** The course mail kinds (contracts section 7). Each is written by the course notices and prepared here at send time. */
	static final String COURSE_RECEIPT = "COURSE_RECEIPT";

	static final String COURSE_INSTALMENT_DUE_SOON = "COURSE_INSTALMENT_DUE_SOON";

	static final String COURSE_INSTALMENT_OVERDUE = "COURSE_INSTALMENT_OVERDUE";

	static final String COURSE_LOCKED = "COURSE_LOCKED";

	private static final Set<String> COURSE_MAIL_KINDS = Set.of(COURSE_RECEIPT, COURSE_INSTALMENT_DUE_SOON,
			COURSE_INSTALMENT_OVERDUE, COURSE_LOCKED);

	/** What a course enrolment has paid: the payments not voided, refunds taken off. Used inside queries that alias the enrolment as e. */
	private static final String COURSE_PAID = "coalesce((select sum(case when r.refund then -r.amount else r.amount end) "
			+ "from lms_payments r where r.enrolment_id = e.id and r.voided_at is null), 0)";

	private static final String COURSE_RECEIPT_SQL = "select p.amount, p.method, p.reference, p.paid_on, p.receipt_no, p.refund, "
			+ "p.voided_at is not null as voided, e.student_id, greatest(e.agreed_total - " + COURSE_PAID + ", 0) as still_due, "
			+ "c.title_en, c.title_bn from lms_payments p join lms_enrolments e on e.id = p.enrolment_id "
			+ "join lms_courses c on c.id = e.course_id where p.id = ?";

	private static final String COURSE_INSTALMENT_SQL = "select i.amount, i.due_on, e.student_id, e.revoked_at is not null as revoked, "
			+ "coalesce((select sum(x.amount) from lms_instalments x where x.enrolment_id = e.id and x.seq < i.seq), 0) as before_amount, "
			+ COURSE_PAID + " as paid, greatest(e.agreed_total - " + COURSE_PAID + ", 0) as still_due, c.title_en, c.title_bn "
			+ "from lms_instalments i join lms_enrolments e on e.id = i.enrolment_id join lms_courses c on c.id = e.course_id "
			+ "where i.enrolment_id = ? and i.seq = ?";

	private static final String COURSE_ENROLMENT_SQL = "select e.student_id, e.revoked_at is not null as revoked, "
			+ "greatest(e.agreed_total - " + COURSE_PAID + ", 0) as still_due, c.title_en, c.title_bn "
			+ "from lms_enrolments e join lms_courses c on c.id = e.course_id where e.id = ?";

	/**
	 * A course mail (contracts section 7). Each row is checked again now and skipped when its subject is gone: a voided or refunded receipt,
	 * an installment already covered, a revoked enrolment, or a course that owes nothing. The key is the payment id for a receipt, the
	 * enrolment, seq and date for an installment, and the enrolment and date for a lock.
	 */
	private Prepared courseMail(ExamOutboundMail row) {
		String kind = row.getKind();
		String key = row.getMessageKey() == null ? "" : row.getMessageKey();
		User student = activeStudent(row.getUserId());
		if (student == null) {
			return null;
		}
		String to = receiptAddress(student);
		if (to == null) {
			return null;
		}
		String name = profiles.findById(student.getId()).map(StudentProfile::getFullName).orElse(null);
		MailRecipient who = new MailRecipient(to, name, Role.STUDENT);
		if (COURSE_RECEIPT.equals(kind)) {
			UUID paymentId = uuidOf(key);
			List<Map<String, Object>> found = paymentId == null ? List.of() : jdbc.queryForList(COURSE_RECEIPT_SQL, paymentId);
			if (found.isEmpty()) {
				return null;
			}
			Map<String, Object> r = found.get(0);
			if (Boolean.TRUE.equals(r.get("voided")) || Boolean.TRUE.equals(r.get("refund"))
					|| !student.getId().equals(r.get("student_id"))) {
				return null;
			}
			RenderedEmail mail = EmailTemplates.courseReceipt(context, who, (String) r.get("title_bn"), (String) r.get("title_en"),
					((BigDecimal) r.get("amount")).toPlainString(), (String) r.get("method"), (String) r.get("reference"),
					DAY.format(((java.sql.Date) r.get("paid_on")).toLocalDate()), (String) r.get("receipt_no"),
					((BigDecimal) r.get("still_due")).toPlainString());
			return new Prepared(to, mail.subject(), mail.text(), mail.html());
		}
		if (COURSE_INSTALMENT_DUE_SOON.equals(kind) || COURSE_INSTALMENT_OVERDUE.equals(kind)) {
			String[] parts = key.split(":");
			if (parts.length != 3) {
				return null;
			}
			UUID enrolmentId = uuidOf(parts[0]);
			LocalDate dueOn = dateOf(parts[2]);
			Integer seq = intOf(parts[1]);
			if (enrolmentId == null || dueOn == null || seq == null) {
				return null;
			}
			List<Map<String, Object>> found = jdbc.queryForList(COURSE_INSTALMENT_SQL, enrolmentId, seq);
			if (found.isEmpty()) {
				return null;
			}
			Map<String, Object> m = found.get(0);
			if (!student.getId().equals(m.get("student_id")) || Boolean.TRUE.equals(m.get("revoked"))
					|| !dueOn.equals(((java.sql.Date) m.get("due_on")).toLocalDate())) {
				return null;
			}
			BigDecimal amount = (BigDecimal) m.get("amount");
			BigDecimal covered = ((BigDecimal) m.get("paid")).subtract((BigDecimal) m.get("before_amount")).max(BigDecimal.ZERO).min(amount);
			BigDecimal uncovered = amount.subtract(covered);
			if (uncovered.signum() <= 0) {
				return null;
			}
			RenderedEmail mail = EmailTemplates.courseInstalmentReminder(context, who, COURSE_INSTALMENT_OVERDUE.equals(kind),
					(String) m.get("title_bn"), (String) m.get("title_en"), uncovered.toPlainString(), DAY.format(dueOn),
					((BigDecimal) m.get("still_due")).toPlainString());
			return new Prepared(to, mail.subject(), mail.text(), mail.html());
		}
		if (COURSE_LOCKED.equals(kind)) {
			String[] parts = key.split(":");
			UUID enrolmentId = parts.length == 2 ? uuidOf(parts[0]) : null;
			if (enrolmentId == null) {
				return null;
			}
			List<Map<String, Object>> found = jdbc.queryForList(COURSE_ENROLMENT_SQL, enrolmentId);
			if (found.isEmpty()) {
				return null;
			}
			Map<String, Object> m = found.get(0);
			BigDecimal stillDue = (BigDecimal) m.get("still_due");
			if (!student.getId().equals(m.get("student_id")) || Boolean.TRUE.equals(m.get("revoked")) || stillDue.signum() <= 0) {
				return null;
			}
			RenderedEmail mail = EmailTemplates.courseLocked(context, who, (String) m.get("title_bn"), (String) m.get("title_en"),
					stillDue.toPlainString());
			return new Prepared(to, mail.subject(), mail.text(), mail.html());
		}
		return null;
	}

	private static Integer intOf(String text) {
		try {
			return Integer.valueOf(text);
		}
		catch (NumberFormatException exception) {
			return null;
		}
	}

	static boolean inHourWindow(Instant liveAt, Instant now) {
		if (liveAt == null || now == null) {
			return false;
		}
		return now.isAfter(liveAt.minus(HOUR_OPEN)) && now.isBefore(liveAt.minus(HOUR_CLOSE));
	}

	static String examKey(UUID studentId, LiveExam exam) {
		return studentId + "/" + exam.getId() + "/" + exam.getLiveAt();
	}

	/**
	 * Where a receipt goes (Phase 4B): the address typed for the order, else the account email when it is verified, else
	 * nowhere (null). The queue uses the same rule, so no receipt row is made for an order with nowhere to send it.
	 */
	static String receiptAddress(LiveExamOrder order, User student) {
		if (order.getReceiptEmail() != null && !order.getReceiptEmail().isBlank()) {
			return order.getReceiptEmail();
		}
		if (student.getEmailVerifiedAt() != null && student.getEmail() != null && !student.getEmail().isBlank()) {
			return student.getEmail();
		}
		return null;
	}

	/** Where a receipt with no typed address goes: the account email, and only when it is verified (plan section 7). */
	static String receiptAddress(User student) {
		if (student.getEmailVerifiedAt() != null && student.getEmail() != null && !student.getEmail().isBlank()) {
			return student.getEmail();
		}
		return null;
	}

	/**
	 * The receipt of one payment on a direct enrolment's plan (plan section 7), with the receipt number and a link, not an
	 * attachment. Nothing goes for a voided payment, since its receipt is no longer valid, nor to a student who is not active
	 * or has no verified email.
	 */
	private Prepared installmentReceipt(ExamOutboundMail row) {
		UUID paymentId = uuidOf(row.getMessageKey());
		if (paymentId == null) {
			return null;
		}
		InstallmentPlanReader.PaymentReceipt receipt = installments.receipt(paymentId, null).orElse(null);
		if (receipt == null || receipt.voided()) {
			return null;
		}
		User student = activeStudent(row.getUserId());
		if (student == null || !student.getId().equals(receipt.studentId())) {
			return null;
		}
		String to = receiptAddress(student);
		if (to == null) {
			return null;
		}
		RenderedEmail mail = EmailTemplates.installmentReceipt(context, new MailRecipient(to, receipt.studentName(), Role.STUDENT),
				!receipt.exam(), nullToEmpty(receipt.itemTitleBn()), nullToEmpty(receipt.itemTitleEn()),
				receipt.amount().toPlainString(), InstallmentPlanReader.methodLabel(receipt.method()), receipt.reference(),
				DAY.format(receipt.paidOn()), receipt.receiptNo(), receipt.dueAfter().toPlainString(),
				receipt.nextDueOn() == null ? null : DAY.format(receipt.nextDueOn()),
				receipt.nextDueAmount() == null ? null : receipt.nextDueAmount().toPlainString());
		return new Prepared(to, mail.subject(), mail.text(), mail.html());
	}

	/**
	 * A reminder that an installment is due soon or overdue (plan section 7), to the student at the verified address, or to the
	 * Master Admin. It is checked again now: skipped when the installment was rescheduled away, when the plan has no live payment,
	 * when its access is revoked, when nothing is owed on the row any more, or when there is no address to send to.
	 */
	private Prepared installmentReminder(ExamOutboundMail row) {
		boolean overdue = ExamOutboundMail.INSTALLMENT_OVERDUE.equals(row.getKind());
		String[] parts = row.getMessageKey() == null ? new String[0] : row.getMessageKey().split("/");
		if (parts.length != (overdue ? 4 : 3) || row.getUserId() == null || !row.getUserId().toString().equals(parts[0])) {
			return null;
		}
		UUID installmentId = uuidOf(parts[1]);
		LocalDate dueOn = dateOf(parts[2]);
		if (installmentId == null || dueOn == null) {
			return null;
		}
		InstallmentPlanReader.DueRow due = installments.dueRow(installmentId).orElse(null);
		if (due == null || !dueOn.equals(due.dueOn()) || due.revoked() || !due.livePayment() || due.uncovered().signum() <= 0) {
			return null;
		}
		boolean toStudent = due.studentId().equals(row.getUserId());
		MailRecipient to;
		String link;
		if (toStudent) {
			User student = activeStudent(row.getUserId());
			String address = student == null ? null : receiptAddress(student);
			if (address == null) {
				return null;
			}
			to = new MailRecipient(address, due.studentName(), Role.STUDENT);
			link = context.site("/my-modules?tab=offline");
		}
		else {
			User admin = users.findByIdAndDeletedAtIsNull(row.getUserId()).orElse(null);
			if (admin == null || !Role.MASTER_ADMIN.name().equals(admin.getRole()) || !"ACTIVE".equals(admin.getStatus())
					|| admin.getEmail() == null || admin.getEmail().isBlank()) {
				return null;
			}
			to = new MailRecipient(admin.getEmail(), null, Role.MASTER_ADMIN);
			link = context.forRole(Role.MASTER_ADMIN, "/staff/installments/" + due.planId());
		}
		RenderedEmail mail = EmailTemplates.installmentReminder(context, to, overdue, toStudent, nullToEmpty(due.studentName()),
				nullToEmpty(due.itemTitleBn()), nullToEmpty(due.itemTitleEn()), due.uncovered().toPlainString(), DAY.format(dueOn),
				due.due().toPlainString(), link);
		return new Prepared(to.email(), mail.subject(), mail.text(), mail.html());
	}

	/** The message key of an installment reminder: the recipient, the installment, its due date, and for overdue the week. */
	static String installmentKey(UUID recipientId, UUID installmentId, LocalDate dueOn, String week) {
		return recipientId + "/" + installmentId + "/" + dueOn + (week == null ? "" : "/" + week);
	}

	private static LocalDate dateOf(String value) {
		try {
			return LocalDate.parse(value);
		}
		catch (DateTimeException exception) {
			return null;
		}
	}

	private static String nullToEmpty(String value) {
		return value == null ? "" : value;
	}

	private static UUID uuidOf(String value) {
		try {
			return UUID.fromString(value);
		}
		catch (IllegalArgumentException | NullPointerException exception) {
			return null;
		}
	}

	private Prepared receipt(ExamOutboundMail row) {
		UUID id = orderId(row);
		if (id == null) {
			return null;
		}
		LiveExamOrder order = orders.findById(id).orElse(null);
		if (order == null || !LiveExamOrder.SUCCEEDED.equals(order.getStatus()) || !grants.existsByOrderId(order.getId())) {
			return null;
		}
		User student = activeStudent(row.getUserId());
		if (student == null || !student.getId().equals(order.getStudentId())) {
			return null;
		}
		String to = receiptAddress(order, student);
		if (to == null) {
			return null;
		}
		Titles titles = titles(order);
		if (titles == null) {
			return null;
		}
		String buyerName = profiles.findById(student.getId()).map(StudentProfile::getFullName).orElse(null);
		boolean module = !LiveExamOrder.EXAM.equals(order.getScope());
		RenderedEmail mail = EmailTemplates.paymentReceipt(context, new MailRecipient(to, buyerName, Role.STUDENT), module,
				titles.bn(), titles.en(), order.getAmount().toPlainString(), order.getPaymentChannel(), order.getTranId(),
				TIME.format(order.getUpdatedAt()), module ? "/my-modules" : "/exam/" + order.getExamId(), order.getReceiptNo());
		return new Prepared(to, mail.subject(), mail.text(), mail.html());
	}

	private Prepared purchaseNotice(ExamOutboundMail row) {
		UUID id = orderId(row);
		if (id == null) {
			return null;
		}
		LiveExamOrder order = orders.findById(id).orElse(null);
		if (order == null || !LiveExamOrder.SUCCEEDED.equals(order.getStatus()) || !grants.existsByOrderId(order.getId())) {
			return null;
		}
		User admin = users.findByIdAndDeletedAtIsNull(row.getUserId()).orElse(null);
		if (admin == null || !Role.MASTER_ADMIN.name().equals(admin.getRole()) || !"ACTIVE".equals(admin.getStatus())
				|| admin.getEmail() == null || admin.getEmail().isBlank()) {
			return null;
		}
		User student = users.findById(order.getStudentId()).orElse(null);
		Titles titles = titles(order);
		if (student == null || titles == null) {
			return null;
		}
		String name = profiles.findById(student.getId()).map(StudentProfile::getFullName).orElse("-");
		String email = student.getEmail() == null ? "-" : student.getEmail();
		String channel = order.getPaymentChannel() == null ? "-" : order.getPaymentChannel();
		String phone = student.getPhone() == null || student.getPhone().isBlank() ? "—" : student.getPhone();
		RenderedEmail mail = EmailTemplates.purchaseNotice(context, name, phone, email, titles.bn(), titles.en(),
				order.getAmount().toPlainString(), channel, order.getTranId(), TIME.format(order.getUpdatedAt()));
		return new Prepared(admin.getEmail(), mail.subject(), mail.text(), mail.html());
	}

	private Titles titles(LiveExamOrder order) {
		if (LiveExamOrder.EXAM.equals(order.getScope())) {
			return exams.findByIdAndDeletedAtIsNull(order.getExamId())
				.map(exam -> new Titles(exam.getTitleBn(), exam.getTitleEn()))
				.orElse(null);
		}
		return modules.findByIdAndDeletedAtIsNull(order.getModuleId())
			.map(module -> new Titles(module.getTitleBn(), module.getTitleEn()))
			.orElse(null);
	}

	private Prepared notice(ExamOutboundMail row, Instant now) {
		ParsedKey key = parse(row.getMessageKey());
		if (key == null || !key.studentId().equals(row.getUserId())) {
			return null;
		}
		User student = activeStudent(row.getUserId());
		LiveExam exam = exams.findByIdAndDeletedAtIsNull(key.examId()).orElse(null);
		if (student == null || exam == null || exam.getLiveAt() == null || !exam.getLiveAt().equals(key.liveAt())) {
			return null;
		}
		// NR-01 (contracts section 8): an exam is visible when it is published and its home category branch is open. A
		// standalone exam has no package, so the package cannot decide.
		if (!LiveExam.PUBLISHED.equals(exam.getStatus()) || visibility.branchHidden(exam.getCategoryId())) {
			return null;
		}
		if (!access.canSit(student.getId(), exam, now)) {
			return null;
		}
		boolean hour = ExamOutboundMail.HOUR_BEFORE.equals(row.getKind());
		if (hour && !inHourWindow(exam.getLiveAt(), now)) {
			return null;
		}
		RenderedEmail mail = EmailTemplates.examNotice(context, hour, exam.getTitleBn(), exam.getTitleEn(),
				TIME.format(exam.getLiveAt()), "/exam/" + exam.getId());
		return new Prepared(student.getEmail(), mail.subject(), mail.text(), mail.html());
	}

	private User activeStudent(UUID userId) {
		User user = users.findByIdAndDeletedAtIsNull(userId).orElse(null);
		if (user == null || !Role.STUDENT.name().equals(user.getRole()) || !"ACTIVE".equals(user.getStatus())) {
			return null;
		}
		if (user.getEmail() == null || user.getEmail().isBlank()) {
			return null;
		}
		return user;
	}

	private static UUID orderId(ExamOutboundMail row) {
		try {
			return UUID.fromString(row.getMessageKey());
		}
		catch (IllegalArgumentException exception) {
			return null;
		}
	}

	private static ParsedKey parse(String messageKey) {
		if (messageKey == null) {
			return null;
		}
		String[] parts = messageKey.split("/", 3);
		if (parts.length != 3) {
			return null;
		}
		try {
			return new ParsedKey(UUID.fromString(parts[0]), UUID.fromString(parts[1]), Instant.parse(parts[2]));
		}
		catch (RuntimeException exception) {
			return null;
		}
	}

	record Prepared(String to, String subject, String text, String html) {
	}

	private record Titles(String bn, String en) {
	}

	private record ParsedKey(UUID studentId, UUID examId, Instant liveAt) {
	}

}
