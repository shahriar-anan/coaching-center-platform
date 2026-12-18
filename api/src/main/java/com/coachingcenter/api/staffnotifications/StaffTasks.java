package com.coachingcenter.api.staffnotifications;

import java.util.UUID;

/**
 * The keys of the shared staff tasks. A notification about a task carries its key; finishing the task calls
 * {@link StaffNotificationWriter#complete} with the same key, which clears it for every staff member.
 */
public final class StaffTasks {

	private StaffTasks() {
	}

	public static String admissionReview(UUID admissionId) {
		return "admission-review:" + admissionId;
	}

	public static String admissionOnboard(UUID admissionId) {
		return "admission-onboard:" + admissionId;
	}

	public static String offlinePayment(UUID paymentId) {
		return "offline-payment:" + paymentId;
	}

	public static String paymentEdit(UUID editId) {
		return "payment-edit:" + editId;
	}

	public static String courseChanges(UUID courseId) {
		return "course-changes:" + courseId;
	}

	public static String courseQuestion(UUID questionId) {
		return "course-question:" + questionId;
	}

	public static String coursePayment(UUID paymentId) {
		return "course-payment:" + paymentId;
	}

	public static String bookOrder(UUID orderId) {
		return "book-order:" + orderId;
	}

	public static String bookStock(UUID bookId) {
		return "book-stock:" + bookId;
	}

	public static String bookRefund(UUID orderId) {
		return "book-refund:" + orderId;
	}

	public static String bookReview(UUID reviewId) {
		return "book-review:" + reviewId;
	}

}
