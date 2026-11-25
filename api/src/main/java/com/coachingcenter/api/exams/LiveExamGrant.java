package com.coachingcenter.api.exams;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "live_exam_grants")
public class LiveExamGrant {

	/** A grant made by a purchase, a bundle purchase, or by hand (V39). */
	public static final String SOURCE_ORDER = "ORDER";

	public static final String SOURCE_MANUAL = "MANUAL";

	public static final String SOURCE_BUNDLE = "BUNDLE";

	/** Access given by an offline admission at onboarding. Its access ends at {@code accessEndsAt}. */
	public static final String SOURCE_OFFLINE = "OFFLINE";

	/** Access given by a course enrolment (online courses). Its access ends with the enrolment (see {@code lmsEnrolmentId}). */
	public static final String SOURCE_COURSE = "COURSE";

	@Id
	private UUID id;

	@Column(name = "student_id", nullable = false)
	private UUID studentId;

	@Column(nullable = false, length = 8)
	private String scope;

	/** Null for an exam grant that names no package (NR-01, R5). */
	@Column(name = "module_id")
	private UUID moduleId;

	@Column(name = "exam_id")
	private UUID examId;

	@Column(name = "order_id")
	private UUID orderId;

	@Column(nullable = false, length = 8)
	private String source;

	@Column(name = "granted_by")
	private UUID grantedBy;

	@Column(length = 500)
	private String reason;

	@Column(name = "created_at", nullable = false)
	private Instant createdAt;

	@Column(name = "revoked_at")
	private Instant revokedAt;

	@Column(name = "revoked_by")
	private UUID revokedBy;

	@Column(name = "revoke_reason", length = 500)
	private String revokeReason;

	/** When an OFFLINE grant's access ends (the course end, in Dhaka time). Null for every other grant (plan C15, section 4.4). */
	@Column(name = "access_ends_at")
	private Instant accessEndsAt;

	/** The course enrolment that made a COURSE grant (null for every other grant). Revoked and restored with the enrolment. */
	@Column(name = "lms_enrolment_id")
	private UUID lmsEnrolmentId;

	public UUID getLmsEnrolmentId() {
		return lmsEnrolmentId;
	}

	public void setLmsEnrolmentId(UUID lmsEnrolmentId) {
		this.lmsEnrolmentId = lmsEnrolmentId;
	}

	public Instant getAccessEndsAt() {
		return accessEndsAt;
	}

	public void setAccessEndsAt(Instant accessEndsAt) {
		this.accessEndsAt = accessEndsAt;
	}

	public UUID getId() {
		return id;
	}

	public void setId(UUID id) {
		this.id = id;
	}

	public UUID getStudentId() {
		return studentId;
	}

	public void setStudentId(UUID studentId) {
		this.studentId = studentId;
	}

	public String getScope() {
		return scope;
	}

	public void setScope(String scope) {
		this.scope = scope;
	}

	public UUID getModuleId() {
		return moduleId;
	}

	public void setModuleId(UUID moduleId) {
		this.moduleId = moduleId;
	}

	public UUID getExamId() {
		return examId;
	}

	public void setExamId(UUID examId) {
		this.examId = examId;
	}

	public UUID getOrderId() {
		return orderId;
	}

	public void setOrderId(UUID orderId) {
		this.orderId = orderId;
	}

	public String getSource() {
		return source;
	}

	public void setSource(String source) {
		this.source = source;
	}

	public UUID getGrantedBy() {
		return grantedBy;
	}

	public void setGrantedBy(UUID grantedBy) {
		this.grantedBy = grantedBy;
	}

	public String getReason() {
		return reason;
	}

	public void setReason(String reason) {
		this.reason = reason;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}

	public void setCreatedAt(Instant createdAt) {
		this.createdAt = createdAt;
	}

	public Instant getRevokedAt() {
		return revokedAt;
	}

	public void setRevokedAt(Instant revokedAt) {
		this.revokedAt = revokedAt;
	}

	public UUID getRevokedBy() {
		return revokedBy;
	}

	public void setRevokedBy(UUID revokedBy) {
		this.revokedBy = revokedBy;
	}

	public String getRevokeReason() {
		return revokeReason;
	}

	public void setRevokeReason(String revokeReason) {
		this.revokeReason = revokeReason;
	}

}
