package com.coachingcenter.api.exams;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

@Service
public class ExamAccessService {

	private final ExamModulePurchaseRepository examPurchases;

	public ExamAccessService(ExamModulePurchaseRepository examPurchases) {
		this.examPurchases = examPurchases;
	}

	/**
	 * Whether a student may open the module. An ENROLLED_ONLY module (linked to the old course system, now removed) is never open:
	 * the LMS grants its exams through its own enrolments (plan section 6).
	 */
	public boolean accessGranted(ExamModule module, UUID studentId) {
		if (!"PUBLISHED".equals(module.getStatus()) || module.getAccessMode() == null) {
			return false;
		}
		return switch (module.getAccessMode()) {
			case "OPEN" -> true;
			case "PURCHASE_REQUIRED" -> hasActiveExamPurchase(module.getId(), studentId);
			default -> false;
		};
	}

	public void requireAccess(ExamModule module, UUID studentId) {
		if (!accessGranted(module, studentId)) {
			throw new ApiException(ErrorCode.EXAM_ACCESS_REQUIRED, HttpStatus.FORBIDDEN, "Exam access is required.");
		}
	}

	boolean hasActiveExamPurchase(UUID moduleId, UUID studentId) {
		return examPurchases.existsByStudentIdAndModuleIdAndStatusAndDeletedAtIsNull(studentId, moduleId, "ACTIVE");
	}

}
