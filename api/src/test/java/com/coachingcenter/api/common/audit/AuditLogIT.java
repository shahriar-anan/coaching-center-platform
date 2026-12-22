package com.coachingcenter.api.common.audit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.context.TestPropertySource;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.auth.CapturingEmailSender;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
@TestPropertySource(properties = { "app.offline-admission.enabled=true", "app.offline-admission.visitor-applications=true" })
class AuditLogIT extends PostgresIntegrationTest {

	private static final Set<String> API_OPERATIONS = Set.of(
			"GET /api/v1/installment-payments/{id}/receipt.pdf",
			"GET /api/v1/installment-plans",
			"GET /api/v1/installment-plans/summary",
			"GET /api/v1/installment-plans/{id}",
			"GET /api/v1/live-exam-grants/quote",
			"GET /api/v1/me/installment-payments/{id}/receipt.pdf",
			"GET /api/v1/me/installment-plans/{id}",
			"POST /api/v1/installment-payments/{id}/void",
			"POST /api/v1/installment-plans/{id}/payments",
			"POST /api/v1/installment-plans/{id}/restore-access",
			"PUT /api/v1/installment-plans/{id}/schedule",
			"POST /api/v1/auth/register",
			"POST /api/v1/auth/activate",
			"POST /api/v1/auth/login",
			"POST /api/v1/auth/refresh",
			"POST /api/v1/auth/logout",
			"POST /api/v1/auth/change-password",
			"POST /api/v1/auth/change-phone",
			"POST /api/v1/auth/forgot-password",
			"POST /api/v1/auth/reset-password",
			"POST /api/v1/auth/verify-email",
			"POST /api/v1/auth/verify-email/resend",
			"GET /api/v1/me",
			"POST /api/v1/instructors",
			"GET /api/v1/instructors",
			"POST /api/v1/instructors/{id}/activation-code",
			"POST /api/v1/admins",
			"GET /api/v1/admins",
			"PATCH /api/v1/admins/{id}/status",
			"DELETE /api/v1/admins/{id}",
			"POST /api/v1/admins/{id}/activation-code",
			"POST /api/v1/students",
			"GET /api/v1/students",
			"GET /api/v1/students/{id}",
			"PATCH /api/v1/students/{id}",
			"PATCH /api/v1/students/{id}/status",
			"POST /api/v1/students/{id}/activation-code",
			"POST /api/v1/students/{id}/password-reset-code",
			"DELETE /api/v1/students/{id}",
			"GET /api/v1/audit-log",
			"POST /api/v1/books",
			"GET /api/v1/books",
			"GET /api/v1/books/{id}",
			"PATCH /api/v1/books/{id}",
			"DELETE /api/v1/books/{id}",
			"POST /api/v1/books/{id}/cover",
			"GET /api/v1/book-categories",
			"POST /api/v1/book-categories",
			"PATCH /api/v1/book-categories/{id}",
			"DELETE /api/v1/book-categories/{id}",
			"GET /api/v1/catalog/books",
			"GET /api/v1/catalog/books/{id}",
			"GET /api/v1/catalog/book-categories",
			"GET /api/v1/me/exam-routine",
			"GET /api/v1/me/exam-results",
			"GET /api/v1/files/{id}",
			"GET /api/v1/catalog/exam-modules",
			"GET /api/v1/catalog/exam-modules/{id}",
			"GET /api/v1/catalog/exam-modules/{moduleId}/components/{componentId}",
			"POST /api/v1/catalog/exam-modules/{moduleId}/components/{componentId}/attempts",
			"GET /api/v1/catalog/exam-modules/{moduleId}/components/{componentId}/attempts",
			"PUT /api/v1/catalog/exam-modules/{moduleId}/components/{componentId}/attempts/answers",
			"POST /api/v1/catalog/exam-modules/{moduleId}/components/{componentId}/attempts/submit",
			"POST /api/v1/catalog/exam-modules/{moduleId}/components/{componentId}/submission/images",
			"POST /api/v1/catalog/exam-modules/{moduleId}/components/{componentId}/submission/images/reorder",
			"DELETE /api/v1/catalog/exam-modules/{moduleId}/components/{componentId}/submission/images/{imageId}",
			"POST /api/v1/catalog/exam-modules/{moduleId}/components/{componentId}/submission/submit",
			"GET /api/v1/catalog/exam-modules/{moduleId}/components/{componentId}/submission",
			"GET /api/v1/catalog/exam-modules/{moduleId}/components/{componentId}/result",
			"GET /api/v1/catalog/exam-modules/{moduleId}/papers/{paperId}/result",
			"GET /api/v1/catalog/exam-modules/{moduleId}/papers/{paperId}/leaderboard",
			"POST /api/v1/exam-modules",
			"PATCH /api/v1/exam-modules/{id}",
			"GET /api/v1/exam-modules",
			"GET /api/v1/exam-modules/{id}",
			"DELETE /api/v1/exam-modules/{id}",
			"POST /api/v1/exam-modules/{id}/archive",
			"PATCH /api/v1/exam-modules/{id}/access",
			"GET /api/v1/exam-modules/{id}/nodes",
			"POST /api/v1/exam-modules/{id}/nodes",
			"PATCH /api/v1/exam-modules/{id}/nodes/{nodeId}",
			"POST /api/v1/exam-modules/{id}/nodes/reorder",
			"DELETE /api/v1/exam-modules/{id}/nodes/{nodeId}",
			"POST /api/v1/exam-modules/{id}/purchases",
			"GET /api/v1/me/exam-module-purchases",
			"POST /api/v1/exam-papers/{paperId}/components",
			"GET /api/v1/exam-components/{componentId}",
			"PATCH /api/v1/exam-components/{componentId}",
			"POST /api/v1/exam-components/{componentId}/schedule",
			"GET /api/v1/exam-papers/{paperId}",
			"PATCH /api/v1/exam-papers/{paperId}",
			"POST /api/v1/exam-components/{componentId}/questions",
			"POST /api/v1/exam-components/{componentId}/questions/{questionId}",
			"PATCH /api/v1/questions/{questionId}",
			"GET /api/v1/questions/{questionId}",
			"POST /api/v1/exam-components/{componentId}/questions/reorder",
			"DELETE /api/v1/exam-components/{componentId}/questions/{questionId}",
			"GET /api/v1/exam-components/{componentId}/attempts",
			"GET /api/v1/exam-components/{componentId}/submissions",
			"POST /api/v1/exam-components/{componentId}/submissions/{submissionId}/evaluation",
			"POST /api/v1/exam-components/{componentId}/results/publish",
			"POST /api/v1/exam-components/{componentId}/results/unpublish",
			"GET /api/v1/exam-components/{componentId}/students/{studentId}/result",
			"GET /api/v1/exam-papers/{paperId}/leaderboard",
			"GET /api/v1/exam-components/{componentId}/question-stats",
			"GET /api/v1/question-bank/questions",
			"POST /api/v1/question-banks",
			"GET /api/v1/question-banks/{id}",
			"DELETE /api/v1/question-banks/{id}/questions/{questionId}",
			"GET /api/v1/exam-files/{id}",
			"GET /api/v1/live-exam-categories",
			"GET /api/v1/live-exam-categories/{id}",
			"POST /api/v1/live-exam-categories",
			"PATCH /api/v1/live-exam-categories/{id}",
			"DELETE /api/v1/live-exam-categories/{id}",
			"POST /api/v1/live-exam-categories/{id}/archive",
			"POST /api/v1/live-exam-categories/{id}/restore",
			"POST /api/v1/live-exam-modules",
			"PATCH /api/v1/live-exam-modules/{id}",
			"POST /api/v1/live-exam-modules/{id}/final-save",
			"POST /api/v1/live-exam-modules/{id}/publish",
			"GET /api/v1/live-exam-modules",
			"GET /api/v1/live-exam-modules/{id}",
			"DELETE /api/v1/live-exam-modules/{id}",
			"POST /api/v1/live-exam-modules/{id}/archive",
			"POST /api/v1/live-exam-modules/{id}/restore",
			"GET /api/v1/live-exam-modules/{id}/cover",
			"POST /api/v1/live-exam-modules/{id}/cover",
			"DELETE /api/v1/live-exam-modules/{id}/cover",
			"GET /api/v1/live-exams/{id}/cover",
			"POST /api/v1/live-exams/{id}/cover",
			"DELETE /api/v1/live-exams/{id}/cover",
			"GET /api/v1/public/live-exams/{id}/cover",
			"POST /api/v1/live-exam-participants/{id}/ready",
			"DELETE /api/v1/live-exam-participants/{id}/ready",
			"GET /api/v1/live-exams/{id}/release-status",
			"POST /api/v1/live-exam-modules/{moduleId}/exams",
			"GET /api/v1/live-exam-modules/{moduleId}/exams",
			"GET /api/v1/live-exams/{id}",
			"PATCH /api/v1/live-exams/{id}",
			"POST /api/v1/live-exams/{id}/final-save",
			"POST /api/v1/live-exams/{id}/publish",
			"POST /api/v1/live-exams/{id}/archive",
			"POST /api/v1/live-exams/{id}/restore",
			"POST /api/v1/live-exams/{id}/questions",
			"POST /api/v1/live-exams/{id}/questions/reorder",
			"PATCH /api/v1/live-exams/{id}/questions/{questionId}",
			"POST /api/v1/live-exams/{id}/question-pdf",
			"POST /api/v1/live-exams/{id}/questions/import/preview",
			"POST /api/v1/live-exams/{id}/questions/import",
			"GET /api/v1/live-exam-modules/{moduleId}/roster/search",
			"POST /api/v1/live-exam-modules/{moduleId}/roster",
			"POST /api/v1/live-exam-modules/{moduleId}/roster/paste",
			"DELETE /api/v1/live-exam-modules/{moduleId}/roster/{studentId}",
			"POST /api/v1/live-exams/{id}/take",
			"POST /api/v1/live-exams/{id}/retake",
			"PUT /api/v1/live-exams/{id}/answers",
			"POST /api/v1/live-exams/{id}/submit",
			"GET /api/v1/live-exams/{id}/result",
			"GET /api/v1/live-exams/{id}/question-pdf",
			"POST /api/v1/live-exams/{id}/answer-pdf","PUT /api/v1/live-exams/{id}/answer-draft","GET /api/v1/live-exams/{id}/answer-draft",
			"GET /api/v1/live-exam-modules/{moduleId}/submissions",
			"GET /api/v1/live-exam-participants/{id}",
			"GET /api/v1/live-exam-participants/{id}/answer-pdf",
			"GET /api/v1/live-exam-participants/{id}/evaluated-pdf",
			"POST /api/v1/live-exam-participants/{id}/evaluation",
			"GET /api/v1/live-exams/{id}/leaderboard",
			"GET /api/v1/live-exams/{id}/leaderboard.csv", // DEC-D
			"GET /api/v1/live-exams/{id}/results-export", // admin result lists, JSON
			"GET /api/v1/live-exams/{id}/results-export.csv", // admin result lists, CSV
			"GET /api/v1/live-exams/{id}/results-export.pdf", // admin result lists, PDF
			"GET /api/v1/live-exams/{id}/evaluated-pdf",
			"GET /api/v1/live-exams/{id}/answer-pdf",
			// NR-01 D: sitting, retake grants, per-exam instructor, participant paper
			"POST /api/v1/live-exams/{id}/instructor",
			"DELETE /api/v1/live-exams/{id}/instructor",
			"POST /api/v1/live-exams/{id}/retake-grants",
			"DELETE /api/v1/live-exams/{id}/retake-grants/{grantId}",
			"GET /api/v1/live-exams/{id}/retake-request",
			"POST /api/v1/live-exams/{id}/retake-request",
			"GET /api/v1/retake-requests",
			"POST /api/v1/retake-requests/{id}/approve",
			"POST /api/v1/retake-requests/{id}/decline",
			"PUT /api/v1/live-exams/{id}/answers/{questionId}",
			"GET /api/v1/live-exams/{id}/attempts",
			"GET /api/v1/live-exam-participants/{id}/question-pdf",
			"POST /api/v1/books/{id}/orders",
			"GET /api/v1/me/orders",
			"GET /api/v1/payments",
			"POST /api/v1/payments/{id}/verify",
			"GET /api/v1/book-orders",
			"PATCH /api/v1/book-orders/{id}",
			"GET /api/v1/auth/google",
			"GET /api/v1/auth/google/callback",
			"GET /api/v1/auth/session",
			"POST /api/v1/me/phone",
			"GET /api/v1/public/live-exam-categories",
			"GET /api/v1/public/live-exam-modules",
			"GET /api/v1/public/live-exam-modules/{id}",
			"GET /api/v1/public/live-exam-modules/{id}/cover",
			"GET /api/v1/public/live-exam-modules/{id}/exams",
			"GET /api/v1/public/live-exams/{id}",
			"POST /api/v1/live-exam-orders",
			"GET /api/v1/live-exam-orders",
			"GET /api/v1/live-exam-orders/status",
			"GET /api/v1/live-exam-orders/{id}",
			"POST /api/v1/live-exam-orders/{id}/cancel",
			"GET /api/v1/live-exam-orders/{tranId}/return",
			"POST /api/v1/live-exam-orders/{tranId}/return",
			"POST /api/v1/live-exam-orders/{tranId}/ipn",
			"POST /api/v1/live-exam-participants/{id}/publish",
			"DELETE /api/v1/live-exams/{id}",
			"DELETE /api/v1/live-exams/{id}/questions/{questionId}",
			"GET /api/v1/live-exam-participation",
			"GET /api/v1/live-exam-participation/summary",
			"GET /api/v1/public/offline-admission/status",
			"POST /api/v1/offline-batches/{id}/routines",
			"GET /api/v1/offline-batches/{id}/routines",
			"GET /api/v1/offline-routines/{id}",
			"PATCH /api/v1/offline-routines/{id}/rows/{index}",
			"POST /api/v1/offline-routines/{id}/instructor-matches",
			"POST /api/v1/offline-routines/{id}/confirm",
			"DELETE /api/v1/offline-routines/{id}",
			"GET /api/v1/offline-routines/{id}/original.pdf",
			"GET /api/v1/offline-routines/{id}/student.pdf",
			"GET /api/v1/offline-batches/{id}/classes",
			"POST /api/v1/offline-batches/{id}/classes",
			"PATCH /api/v1/offline-classes/{id}",
			"DELETE /api/v1/offline-classes/{id}",
			"GET /api/v1/offline-batches/{batchId}/results",
			"POST /api/v1/offline-classes/{classId}/results/preview",
			"POST /api/v1/offline-classes/{classId}/results",
			"GET /api/v1/offline-classes/{classId}/results",
			"POST /api/v1/offline-classes/{classId}/results/publish",
			"DELETE /api/v1/offline-classes/{classId}/results/staged",
			"GET /api/v1/offline-classes/{classId}/results/{sheetId}/file",
			"GET /api/v1/me/admission/routine",
			"GET /api/v1/finance/summary",
			"GET /api/v1/finance/monthly",
			"GET /api/v1/finance/batches",
			"GET /api/v1/finance/instructors",
			"GET /api/v1/finance/entries",
			"GET /api/v1/finance/entries.csv",
			"GET /api/v1/payment-records",
			"GET /api/v1/payment-records/edits",
			"POST /api/v1/payment-records/{kind}/{id}/edits",
			"POST /api/v1/payment-edits/{id}/finalize",
			"POST /api/v1/payment-edits/{id}/reject",
			"GET /api/v1/offline-instructors",
			"GET /api/v1/me/admission",
			"GET /api/v1/offline-admissions/overdue",
			"GET /api/v1/me/admission/batch-routine.pdf",
			"GET /api/v1/offline-admissions/{id}/history",
			"GET /api/v1/me/admission/items",
			// ACC-R: the accounting reads (home, entries list and CSV), accounting/report (R1)
			"GET /api/v1/accounting/dashboard",
			"GET /api/v1/accounting/entries",
			"GET /api/v1/accounting/entries.csv",
			"GET /api/v1/accounting/reports/owed",
			"GET /api/v1/accounting/reports/monthly",
			"GET /api/v1/accounting/groups/{id}/summary",
			"GET /api/v1/accounting/payees/{id}/statement",
			"GET /api/v1/offline-admissions/counts",
			"POST /api/v1/offline-admissions/desk",
			"GET /api/v1/offline-admissions/{id}/activation-code",
			"POST /api/v1/offline-admissions/{id}/activation-code",
			"GET /api/v1/offline-fee-payments",
			"POST /api/v1/offline-fee-payments/{id}/reject",
			"POST /api/v1/offline-admissions/{id}/payments",
			"GET /api/v1/offline-batches/{id}",
			"GET /api/v1/me/admission/payments/{id}/receipt.pdf",
			"POST /api/v1/offline-admissions/{id}/request-changes",
			"POST /api/v1/offline-admissions/{id}/ready",
			"GET /api/v1/offline-batches/{id}/routine.pdf",
			"POST /api/v1/offline-admissions/{id}/onboard","GET /api/v1/live-exam-modules/{id}/whatsapp","PUT /api/v1/live-exam-modules/{id}/whatsapp",
"GET /api/v1/offline-admissions/{id}/next-roll",
"PATCH /api/v1/offline-admissions/{id}/roll",
			"GET /api/v1/offline-fee-payments/{id}/receipt.pdf",
			"POST /api/v1/offline-batches",
			"GET /api/v1/offline-admissions",
			"POST /api/v1/offline-admissions/{id}/close",
			"POST /api/v1/offline-admissions/{id}/delete-from-batch",
			"GET /api/v1/offline-batches",
			"PATCH /api/v1/offline-batches/{id}",
			"POST /api/v1/offline-admissions/{id}/back-to-review",
			"PUT /api/v1/offline-batches/{id}/routine-pdf",
			"PUT /api/v1/offline-batches/{id}/photo",
			"DELETE /api/v1/offline-batches/{id}/photo",
			"GET /api/v1/offline-batches/{id}/photo",
			"POST /api/v1/offline-batches/{id}/publish",
			"POST /api/v1/offline-batches/{id}/unpublish",
			"POST /api/v1/public/offline-applications",
			"PUT /api/v1/public/offline-applications/{token}/form",
			"PUT /api/v1/public/offline-applications/{token}/photo",
			"POST /api/v1/public/offline-applications/{token}/submit",
			"GET /api/v1/public/offline-applications/reopen/{linkToken}",
			// Anonymous browser failure reports (PDF viewer plan 1.4): logged, nothing stored, nothing audited.
			"POST /api/v1/public/client-events",
			"GET /api/v1/me/admissions",
			"POST /api/v1/me/admission/apply",
			"POST /api/v1/me/admission/join",
			"GET /api/v1/me/admissions/{id}/items",
			"GET /api/v1/me/admissions/{id}/routine",
			"GET /api/v1/me/admissions/{id}/batch-routine.pdf",
			"GET /api/v1/me/admissions/{id}/fees",
			"GET /api/v1/me/admissions/{admissionId}/results",
			"GET /api/v1/me/admissions/{admissionId}/results/{classId}",
			"POST /api/v1/offline-admissions/{id}/resend-code",
			"GET /api/v1/public/offline-batches",
			"GET /api/v1/public/offline-batches/{id}",
			"GET /api/v1/public/offline-batches/{id}/photo",
			"GET /api/v1/public/offline-batches/{id}/routine.pdf",
			"POST /api/v1/offline-batches/{id}/archive",
			"GET /api/v1/offline-admissions/{id}/signed-form",
			"DELETE /api/v1/offline-admissions/{id}/items/{itemId}",
			"POST /api/v1/offline-admissions/{id}/items",
			"GET /api/v1/offline-admissions/{id}/photo",
			"GET /api/v1/offline-admissions/{id}/fees",
			"GET /api/v1/me/admission/fees",
			"POST /api/v1/offline-fee-payments/{id}/approve",
			"PATCH /api/v1/offline-admissions/{id}/terms",
			"POST /api/v1/offline-fee-payments/{id}/void",
			"GET /api/v1/offline-admissions/{id}",
			"GET /api/v1/offline-batches/{id}/students",
			"PUT /api/v1/offline-admissions/{id}/signed-form",
			"PATCH /api/v1/offline-admissions/{id}/setup",
			"PUT /api/v1/me/admission/form",
			"PUT /api/v1/me/admission/photo",
			"POST /api/v1/me/admission/submit",
			"GET /api/v1/me/notices",
			"GET /api/v1/me/notices/unread-count",
			"POST /api/v1/me/notices/{id}/read",
			"POST /api/v1/me/notices/read-all",
			"GET /api/v1/me/live-exam-orders",
			"GET /api/v1/me/live-exam-orders/summary",
			"GET /api/v1/me/live-exam-orders/{id}/receipt.pdf",
			"GET /api/v1/me/live-exam-access",
			"GET /api/v1/me/offline-purchases",
			"GET /api/v1/public/exam-site/status",
			"GET /api/v1/public/site-stats",
			// The homepage video (site settings, 12 Dec 2026)
			"GET /api/v1/public/homepage-video",
			// Blog and materials (12 Dec): staff, and the public reading and likes
			"GET /api/v1/public/blog/categories",
			"GET /api/v1/staff/blog/categories",
			"POST /api/v1/staff/blog/categories",
			"PUT /api/v1/staff/blog/categories/{id}",
			"DELETE /api/v1/staff/blog/categories/{id}",
			"GET /api/v1/staff/blog/posts",
			"GET /api/v1/staff/blog/posts/{id}",
			"POST /api/v1/staff/blog/posts",
			"PUT /api/v1/staff/blog/posts/{id}",
			"POST /api/v1/staff/blog/posts/{id}/publish",
			"POST /api/v1/staff/blog/posts/{id}/hide",
			"POST /api/v1/staff/blog/posts/{id}/pin",
			"DELETE /api/v1/staff/blog/posts/{id}",
			"PUT /api/v1/staff/blog/posts/{id}/cover",
			"DELETE /api/v1/staff/blog/posts/{id}/cover",
			"GET /api/v1/staff/blog/posts/{id}/cover",
			"GET /api/v1/public/blog/posts",
			"GET /api/v1/public/blog/posts/{id}",
			"GET /api/v1/public/blog/posts/{id}/cover",
			"PUT /api/v1/public/blog/posts/{id}/like",
			"DELETE /api/v1/public/blog/posts/{id}/like",
			// Blog comments (13 Dec): writing and deleting one's own comment are not audited; staff hide, show and delete are.
			"GET /api/v1/public/blog/posts/{id}/comments",
			"POST /api/v1/blog/posts/{id}/comments",
			"DELETE /api/v1/blog/comments/{id}",
			"GET /api/v1/staff/blog/comments",
			"POST /api/v1/staff/blog/comments/{id}/hide",
			"POST /api/v1/staff/blog/comments/{id}/show",
			"DELETE /api/v1/staff/blog/comments/{id}",
			// SHOP-B: the public catalogue and storefront, and the staff sections, banners, preview and search misses
			"GET /api/v1/public/shop/home",
			"GET /api/v1/public/shop/books",
			"GET /api/v1/public/shop/suggest",
			"GET /api/v1/public/shop/books/{id}",
			"GET /api/v1/public/shop/books/{id}/related",
			"GET /api/v1/public/shop/books/{id}/cover",
			"GET /api/v1/public/shop/books/{id}/images/{imageId}",
			"GET /api/v1/public/shop/books/{id}/sample",
			"GET /api/v1/public/shop/writers/{id}",
			"GET /api/v1/public/shop/sets/{id}",
			"GET /api/v1/public/shop/banners/{id}/image",
			"GET /api/v1/public/shop/categories",
			"GET /api/v1/public/shop/tags",
			"GET /api/v1/public/shop/info",
			"GET /api/v1/staff/shop/sections",
			"POST /api/v1/staff/shop/sections",
			"PUT /api/v1/staff/shop/sections/{id}",
			"DELETE /api/v1/staff/shop/sections/{id}",
			"POST /api/v1/staff/shop/sections/order",
			"GET /api/v1/staff/shop/banners",
			"POST /api/v1/staff/shop/banners",
			"PUT /api/v1/staff/shop/banners/{id}",
			"DELETE /api/v1/staff/shop/banners/{id}",
			"POST /api/v1/staff/shop/banners/order",
			"GET /api/v1/staff/shop/banners/{id}/image",
			"GET /api/v1/staff/shop/storefront/preview",
			"GET /api/v1/staff/shop/search-misses",
			"DELETE /api/v1/staff/shop/search-misses/{query}",
			// SHOP-FOUNDATION
			"GET /api/v1/staff/shop/settings",
			"PUT /api/v1/staff/shop/settings",
			// SHOP-D: reviews (student writes are not audited; staff approve, hide, feature and delete are), wishlist and back-in-stock alerts
			"GET /api/v1/public/shop/books/{id}/reviews",
			"PUT /api/v1/shop/books/{id}/review",
			"DELETE /api/v1/shop/books/{id}/review",
			"GET /api/v1/staff/shop/reviews",
			"POST /api/v1/staff/shop/reviews/{id}/approve",
			"POST /api/v1/staff/shop/reviews/{id}/hide",
			"POST /api/v1/staff/shop/reviews/{id}/feature",
			"DELETE /api/v1/staff/shop/reviews/{id}",
			"GET /api/v1/shop/wishlist",
			"GET /api/v1/shop/wishlist/ids",
			"PUT /api/v1/shop/wishlist/{bookId}",
			"DELETE /api/v1/shop/wishlist/{bookId}",
			"GET /api/v1/shop/stock-alerts/ids",
			"PUT /api/v1/shop/stock-alerts/{bookId}",
			"DELETE /api/v1/shop/stock-alerts/{bookId}",
			"GET /api/v1/staff/materials/topics",
			"POST /api/v1/staff/materials/topics",
			"PUT /api/v1/staff/materials/topics/{id}",
			"DELETE /api/v1/staff/materials/topics/{id}",
			"GET /api/v1/staff/materials",
			"POST /api/v1/staff/materials/order",
			"GET /api/v1/staff/materials/{id}",
			"POST /api/v1/staff/materials",
			"PUT /api/v1/staff/materials/{id}",
			"POST /api/v1/staff/materials/{id}/publish",
			"POST /api/v1/staff/materials/{id}/hide",
			"DELETE /api/v1/staff/materials/{id}",
			"PUT /api/v1/staff/materials/{id}/file",
			"GET /api/v1/staff/materials/{id}/file",
			"GET /api/v1/public/materials/topics",
			"GET /api/v1/public/materials",
			"GET /api/v1/public/materials/{id}/file",
			"GET /api/v1/staff/homepage-video",
			"PUT /api/v1/staff/homepage-video",
			"PUT /api/v1/staff/homepage-video/order",
			"DELETE /api/v1/staff/homepage-video",
			"GET /api/v1/live-exam-modules/{moduleId}/roster",
			"GET /api/v1/students/{id}/live-exam-access",
			"GET /api/v1/students/{id}/live-exam-results",
			"PATCH /api/v1/me",
			"GET /api/v1/live-exam-submissions",
			"GET /api/v1/live-exams/{id}/results",
			"POST /api/v1/live-exams/{id}/publish-results",
			"POST /api/v1/live-exams/{id}/copy",
			"GET /api/v1/public/live-exams",
			"POST /api/v1/live-exam-grants",
			"GET /api/v1/live-exam-modules/{moduleId}/enrolments",
			"GET /api/v1/live-exams/{examId}/enrolments",
			"DELETE /api/v1/live-exam-grants/{id}",
			"POST /api/v1/live-exam-orders/{id}/confirm",
			"POST /api/v1/live-exam-orders/{id}/reject",
			"POST /api/v1/live-exam-orders/{id}/refund",
			"GET /api/v1/site-notices",
			"GET /api/v1/site-notices/{id}",
			"POST /api/v1/site-notices",
			"PUT /api/v1/site-notices/{id}",
			"POST /api/v1/site-notices/{id}/publish",
			"POST /api/v1/site-notices/{id}/unpublish",
			"DELETE /api/v1/site-notices/{id}",
			// SHOP-A: the catalogue (categories, tags, writers, books, files, stock, bulk and CSV, sets, discounts)
			"GET /api/v1/staff/shop/categories",
			"POST /api/v1/staff/shop/categories",
			"PUT /api/v1/staff/shop/categories/{id}",
			"DELETE /api/v1/staff/shop/categories/{id}",
			"POST /api/v1/staff/shop/categories/order",
			"GET /api/v1/staff/shop/tags",
			"POST /api/v1/staff/shop/tags",
			"PUT /api/v1/staff/shop/tags/{id}",
			"DELETE /api/v1/staff/shop/tags/{id}",
			"POST /api/v1/staff/shop/tags/order",
			"GET /api/v1/staff/shop/writers",
			"POST /api/v1/staff/shop/writers",
			"PUT /api/v1/staff/shop/writers/{id}",
			"DELETE /api/v1/staff/shop/writers/{id}",
			"GET /api/v1/staff/shop/publishers",
			"GET /api/v1/staff/shop/books",
			"GET /api/v1/staff/shop/books/{id}",
			"POST /api/v1/staff/shop/books",
			"PUT /api/v1/staff/shop/books/{id}",
			"POST /api/v1/staff/shop/books/{id}/publish",
			"POST /api/v1/staff/shop/books/{id}/hide",
			"DELETE /api/v1/staff/shop/books/{id}",
			"POST /api/v1/staff/shop/books/{id}/duplicate",
			"PUT /api/v1/staff/shop/books/{id}/cover",
			"DELETE /api/v1/staff/shop/books/{id}/cover",
			"GET /api/v1/staff/shop/books/{id}/cover",
			"POST /api/v1/staff/shop/books/{id}/images",
			"DELETE /api/v1/staff/shop/books/{id}/images/{imageId}",
			"POST /api/v1/staff/shop/books/{id}/images/order",
			"GET /api/v1/staff/shop/books/{id}/images/{imageId}",
			"PUT /api/v1/staff/shop/books/{id}/sample",
			"DELETE /api/v1/staff/shop/books/{id}/sample",
			"GET /api/v1/staff/shop/books/{id}/sample",
			"POST /api/v1/staff/shop/books/bulk",
			"GET /api/v1/staff/shop/books.csv",
			"POST /api/v1/staff/shop/books/import/preview",
			"POST /api/v1/staff/shop/books/import/{token}/commit",
			"GET /api/v1/staff/shop/stock/moves",
			"POST /api/v1/staff/shop/stock/adjust",
			"PUT /api/v1/staff/shop/stock/{bookId}/manual",
			"GET /api/v1/staff/shop/stock/low",
			"GET /api/v1/staff/shop/stock/alerts",
			"GET /api/v1/staff/shop/sets",
			"GET /api/v1/staff/shop/sets/{id}",
			"POST /api/v1/staff/shop/sets",
			"PUT /api/v1/staff/shop/sets/{id}",
			"POST /api/v1/staff/shop/sets/{id}/publish",
			"POST /api/v1/staff/shop/sets/{id}/hide",
			"DELETE /api/v1/staff/shop/sets/{id}",
			"GET /api/v1/staff/shop/discounts",
			"POST /api/v1/staff/shop/discounts",
			"PUT /api/v1/staff/shop/discounts/{id}",
			"DELETE /api/v1/staff/shop/discounts/{id}",
			// Notice photos and PDF (notice media plan, F1).
			"POST /api/v1/site-notices/{id}/photos",
			"DELETE /api/v1/site-notices/{id}/photos/{fileId}",
			"PUT /api/v1/site-notices/{id}/photos/order",
			"PUT /api/v1/site-notices/{id}/pdf",
			"DELETE /api/v1/site-notices/{id}/pdf",
			"GET /api/v1/site-notices/{id}/files/{fileId}",
			"GET /api/v1/public/site-notices/{id}/photos/{fileId}",
			"GET /api/v1/public/site-notices/{id}/pdf",
			// Student profile picture (F2).
			"GET /api/v1/me/photo",
			"PUT /api/v1/me/photo",
			"DELETE /api/v1/me/photo",
			// Package routine PDF (F3).
			"GET /api/v1/live-exam-modules/{id}/routine-pdf",
			"PUT /api/v1/live-exam-modules/{id}/routine-pdf",
			"DELETE /api/v1/live-exam-modules/{id}/routine-pdf",
			"GET /api/v1/public/live-exam-modules/{id}/routine.pdf",
			// Reviewer pictures (reviews photo change).
			"GET /api/v1/public/reviews/{id}/photo",
			"GET /api/v1/staff/reviews/{id}/photo",
			"GET /api/v1/public/site-notices",
			"GET /api/v1/public/site-notices/{id}",
			"PUT /api/v1/live-exams/{id}/answers-released",
			"PATCH /api/v1/instructors/{id}/status",
			"DELETE /api/v1/instructors/{id}",
			"POST /api/v1/announcements",
			"GET /api/v1/announcements",
			"GET /api/v1/announcements/preview",
			"PUT /api/v1/announcements/{id}/withdraw",
			"GET /api/v1/me/announcements",
			"GET /api/v1/system-status",
			// Staff notification centre (staff pay plan, phase 1)
			"GET /api/v1/me/staff-notifications",
			"GET /api/v1/me/staff-notifications/unread-count",
			"POST /api/v1/me/staff-notifications/{id}/read",
			"POST /api/v1/me/staff-notifications/read-all",
			// Staff pay ledger (staff pay plan, phase 3)
			"GET /api/v1/staff-pay/people",
			"GET /api/v1/staff-pay/people/{userId}",
			"GET /api/v1/staff-pay/people/{userId}/ledger",
			"GET /api/v1/staff-pay/people/{userId}/payout-accounts",
			"POST /api/v1/staff-pay/people/{userId}/payments",
			"POST /api/v1/staff-pay/people/{userId}/adjustments",
			"POST /api/v1/staff-pay/ledger/{id}/void",
			"GET /api/v1/staff-pay/defaults",
			"PUT /api/v1/staff-pay/defaults",
			"PUT /api/v1/staff-pay/people/{userId}/settings",
			"GET /api/v1/me/pay/summary",
			"GET /api/v1/me/pay/ledger",
			// System Admin salary (staff pay plan, phase 5)
			"GET /api/v1/me/pay/salary",
			"GET /api/v1/staff-pay/people/{userId}/salary",
			// Instructor marking pay (staff pay plan, phase 4)
			"GET /api/v1/me/pay/marking",
			"GET /api/v1/staff-pay/people/{userId}/marking",
			// Staff pay overview and analytics (staff pay plan, phase 6)
			"GET /api/v1/staff-pay/overview",
			"GET /api/v1/staff-pay/analytics",
			// Pay per written exam and the marker (staff pay plan, phase 8)
			"GET /api/v1/live-exams/{id}/pay-terms",
			"PUT /api/v1/live-exams/{id}/pay-terms",
			"GET /api/v1/me/pay/exams",
			// Payout accounts (staff pay plan, phase 2)
			"GET /api/v1/me/payout-accounts",
			"POST /api/v1/me/payout-accounts",
			"PUT /api/v1/me/payout-accounts/{id}",
			"DELETE /api/v1/me/payout-accounts/{id}",
			"POST /api/v1/me/payout-accounts/{id}/preferred",
			// A: NR-01 authoring
			"POST /api/v1/live-exams",
			"GET /api/v1/live-exams/{id}/pending-changes",
			"DELETE /api/v1/live-exams/{id}/pending-changes",
			"GET /api/v1/live-exam-pending-changes",
			"GET /api/v1/live-exams/{id}/preview",
			"GET /api/v1/live-exams/{id}/preview/question-pdf",
			// B: packages and catalog (NR-01)
			"POST /api/v1/live-exam-modules/{id}/exams/{examId}",
			"DELETE /api/v1/live-exam-modules/{id}/exams/{examId}",
			"PATCH /api/v1/live-exam-modules/{id}/exams/order",
			"POST /api/v1/live-exam-modules/{id}/exams/bulk",
			"GET /api/v1/live-exam-modules/{id}/exams/members",
			"GET /api/v1/live-exam-modules/{id}/pending-changes",
			"DELETE /api/v1/live-exam-modules/{id}/pending-changes",
			"GET /api/v1/live-exam-modules/{id}/staged-summary",
			"POST /api/v1/live-exam-modules/{id}/publish-changes",
			"PUT /api/v1/live-exams/{id}/popular",
			"PUT /api/v1/live-exam-modules/{id}/popular",
			"GET /api/v1/live-exams",
			"GET /api/v1/public/live-exam-categories/{id}/exams",
			"GET /api/v1/me/favourites",
			"PUT /api/v1/me/favourites/exams/{id}",
			"DELETE /api/v1/me/favourites/exams/{id}",
			"PUT /api/v1/me/favourites/packages/{id}",
			"DELETE /api/v1/me/favourites/packages/{id}",
			// Reviews of exams and packages (reviews plan, section 6)
			"GET /api/v1/me/reviews",
			"GET /api/v1/me/reviews/{kind}/{id}",
			"PUT /api/v1/me/reviews/{kind}/{id}",
			"DELETE /api/v1/me/reviews/{kind}/{id}",
			"GET /api/v1/public/reviews/featured",
			"GET /api/v1/public/reviews/{kind}/{id}",
			"GET /api/v1/staff/reviews",
			"GET /api/v1/staff/reviews/counts",
			"GET /api/v1/staff/reviews/pending-count",
			"PUT /api/v1/staff/reviews/{id}/status",
			"PUT /api/v1/staff/reviews/{id}/featured",
			// LMS-S: online courses, staff authoring (S1: categories, instructors, uploads)
			"GET /api/v1/staff/lms/categories",
			"GET /api/v1/staff/lms/categories/{id}",
			"POST /api/v1/staff/lms/categories",
			"PUT /api/v1/staff/lms/categories/{id}",
			"DELETE /api/v1/staff/lms/categories/{id}",
			"POST /api/v1/staff/lms/categories/order",
			"GET /api/v1/staff/lms/instructors",
			"POST /api/v1/staff/lms/instructors",
			"PUT /api/v1/staff/lms/instructors/{id}",
			"GET /api/v1/staff/lms/instructor-accounts",
			"POST /api/v1/staff/lms/uploads",
			"GET /api/v1/staff/lms/files/{storedName}",
			"GET /api/v1/public/lms/files/{storedName}",
			// LMS-S: online courses, staff authoring (S2: courses, drafts, staging, publishing)
			"GET /api/v1/staff/lms/courses",
			"POST /api/v1/staff/lms/courses",
			"GET /api/v1/staff/lms/courses/{id}",
			"PUT /api/v1/staff/lms/courses/{id}/draft",
			"POST /api/v1/staff/lms/courses/{id}/discard",
			"POST /api/v1/staff/lms/courses/{id}/publish",
			"POST /api/v1/staff/lms/courses/{id}/archive",
			"POST /api/v1/staff/lms/courses/{id}/restore",
			"DELETE /api/v1/staff/lms/courses/{id}",
			// LMS-S: online courses, staff authoring (S3: the YouTube check and the exam picker)
			"GET /api/v1/staff/lms/youtube",
			"GET /api/v1/staff/lms/exam-options",
			// LMS-C: community (questions, reviews, announcements)
			"GET /api/v1/me/lms/items/{id}/questions",
			"POST /api/v1/me/lms/items/{id}/questions",
			"DELETE /api/v1/me/lms/questions/{id}",
			"GET /api/v1/staff/lms/courses/{id}/questions",
			"POST /api/v1/staff/lms/questions/{id}/answers",
			"POST /api/v1/staff/lms/questions/{id}/hide",
			"POST /api/v1/me/lms/courses/{id}/review",
			"GET /api/v1/staff/lms/courses/{id}/reviews",
			"POST /api/v1/staff/lms/reviews/{id}/moderate",
			"GET /api/v1/staff/lms/courses/{id}/announcements",
			"POST /api/v1/staff/lms/courses/{id}/announcements",
			// LMS-P: online courses, catalogue and learning (P1 and P2)
			"GET /api/v1/lms/categories",
			"GET /api/v1/lms/courses",
			"GET /api/v1/lms/courses/{id}",
			"GET /api/v1/lms/courses/{id}/routine.pdf",
			"GET /api/v1/lms/courses/{id}/reviews",
			"POST /api/v1/lms/courses/{id}/enrol",
			"PUT /api/v1/me/favourites/courses/{id}",
			"DELETE /api/v1/me/favourites/courses/{id}",
			"GET /api/v1/me/lms/courses",
			"GET /api/v1/me/lms/items/{id}",
			"GET /api/v1/me/lms/items/{id}/play",
			"GET /api/v1/me/lms/items/{id}/file",
			"POST /api/v1/me/lms/items/{id}/progress",
			"GET /api/v1/staff/lms/courses/{id}/watch",
			// LMS-M: course orders, callbacks and the student's payments (money and access, M1)
			"POST /api/v1/lms/orders",
			"GET /api/v1/lms/orders/{tranId}",
			"GET /api/v1/course-orders/{tranId}/return",
			"POST /api/v1/course-orders/{tranId}/return",
			"POST /api/v1/course-orders/{tranId}/ipn",
			// Course packages (docs/courses/course-packages-plan.md)
			"GET /api/v1/staff/lms/packages",
			"GET /api/v1/staff/lms/packages/course-options",
			"GET /api/v1/staff/lms/packages/{id}",
			"POST /api/v1/staff/lms/packages",
			"PUT /api/v1/staff/lms/packages/{id}",
			"POST /api/v1/staff/lms/packages/{id}/publish",
			"POST /api/v1/staff/lms/packages/{id}/unpublish",
			"POST /api/v1/staff/lms/packages/order",
			"DELETE /api/v1/staff/lms/packages/{id}",
			"GET /api/v1/lms/packages",
			"GET /api/v1/lms/packages/{id}",
			"POST /api/v1/lms/package-orders",
			"GET /api/v1/lms/package-orders/{tranId}",
			"GET /api/v1/course-package-orders/{tranId}/return",
			"POST /api/v1/course-package-orders/{tranId}/return",
			"POST /api/v1/course-package-orders/{tranId}/ipn",
			"GET /api/v1/me/lms/payments",
			"GET /api/v1/me/lms/payments/{id}/receipt.pdf",
			// LMS-M3: staff money and access
			"GET /api/v1/staff/lms/courses/{id}/enrolments",
			"GET /api/v1/staff/lms/enrolments/{id}",
			"POST /api/v1/staff/lms/enrolments/{id}/payments",
			"POST /api/v1/staff/lms/enrolments/{id}/extend",
			"POST /api/v1/staff/lms/enrolments/{id}/revoke",
			"POST /api/v1/staff/lms/enrolments/{id}/refund",
			"POST /api/v1/staff/lms/payments/{id}/void",
			"POST /api/v1/staff/lms/payments/{id}/reviewed",
			"GET /api/v1/staff/lms/payments",
			"POST /api/v1/staff/lms/grants",
			"GET /api/v1/staff/lms/students",
			"GET /api/v1/staff/lms/batches",
			// LMS-M4: one student's enrolments across the courses (G3)
			"GET /api/v1/staff/lms/students/{id}/enrolments",
			// ACC-L: accounting ledger, groups, types and money accounts (L1).
			"GET /api/v1/accounting/groups",
			"POST /api/v1/accounting/groups",
			"PATCH /api/v1/accounting/groups/{id}",
			"POST /api/v1/accounting/groups/{id}/archive",
			"POST /api/v1/accounting/groups/{id}/restore",
			"POST /api/v1/accounting/groups/order",
			"GET /api/v1/accounting/groups/{id}/types",
			"POST /api/v1/accounting/groups/{id}/types",
			"POST /api/v1/accounting/groups/{id}/types/order",
			"PATCH /api/v1/accounting/types/{id}",
			"POST /api/v1/accounting/types/{id}/archive",
			"POST /api/v1/accounting/types/{id}/restore",
			"GET /api/v1/accounting/accounts",
			"POST /api/v1/accounting/accounts",
			"PATCH /api/v1/accounting/accounts/{id}",
			"POST /api/v1/accounting/accounts/{id}/archive",
			"POST /api/v1/accounting/accounts/{id}/restore",
			"POST /api/v1/accounting/accounts/order",
			// ACC-L: payees, the offline instructors mirror, last prices and linkable users (L2).
			"GET /api/v1/accounting/groups/{id}/payees",
			"POST /api/v1/accounting/groups/{id}/payees",
			"GET /api/v1/accounting/payees",
			"GET /api/v1/accounting/payees/{id}",
			"PATCH /api/v1/accounting/payees/{id}",
			"POST /api/v1/accounting/payees/{id}/archive",
			"POST /api/v1/accounting/payees/{id}/restore",
			"GET /api/v1/accounting/payees/{id}/last-prices",
			"GET /api/v1/accounting/users/linkable",
			// ACC-L: entries, several at once, copy last month and the entry page (L3).
			"POST /api/v1/accounting/entries",
			"POST /api/v1/accounting/entries/many",
			"GET /api/v1/accounting/groups/{id}/copy-source",
			"GET /api/v1/accounting/entries/{id}",
			// ACC-L: edit and void of an entry (L4).
			"PATCH /api/v1/accounting/entries/{id}",
			// SHOP-C
			"POST /api/v1/public/shop/quote",
			"POST /api/v1/shop/orders",
			"POST /api/v1/shop/orders/{id}/pay",
			"POST /api/v1/shop/orders/{id}/cancel",
			"GET /api/v1/shop/orders/{tranId}/return",
			"POST /api/v1/shop/orders/{tranId}/return",
			"POST /api/v1/shop/orders/{tranId}/ipn",
			"GET /api/v1/shop/orders",
			"GET /api/v1/shop/orders/{id}",
			"GET /api/v1/shop/orders/{id}/receipt.pdf",
			"GET /api/v1/shop/last-address",
			"GET /api/v1/staff/shop/orders",
			"GET /api/v1/staff/shop/orders/{id}",
			"POST /api/v1/staff/shop/orders/{id}/action",
			"POST /api/v1/staff/shop/orders/bulk",
			"GET /api/v1/staff/shop/orders/{id}/invoice.pdf",
			"GET /api/v1/staff/shop/orders/{id}/slip.pdf",
			"GET /api/v1/staff/shop/orders/print.pdf",
			"GET /api/v1/staff/shop/orders.csv",
			"GET /api/v1/staff/shop/couriers",
			"POST /api/v1/staff/shop/couriers",
			"PUT /api/v1/staff/shop/couriers/{id}",
			"DELETE /api/v1/staff/shop/couriers/{id}",
			"GET /api/v1/staff/shop/customers",
			"GET /api/v1/staff/shop/customers/{userId}",
			"GET /api/v1/staff/shop/cod-blocks",
			"POST /api/v1/staff/shop/cod-blocks",
			"DELETE /api/v1/staff/shop/cod-blocks/{id}",
			// Preparation tracks (18 Dec): the public homepage, and the staff read, edit and clear
			"GET /api/v1/public/homepage/prep-tracks",
			"GET /api/v1/staff/homepage/prep-tracks",
			"PUT /api/v1/staff/homepage/prep-tracks",
			"DELETE /api/v1/staff/homepage/prep-tracks",
			// Exam question paper for a student who sat the exam (18 Dec)
			"GET /api/v1/live-exams/{id}/my-question-pdf",
			// Library activity and book facts (19 Dec): Master Admin only
			"GET /api/v1/staff/shop/activity",
			"GET /api/v1/staff/shop/activity/staff",
			"GET /api/v1/staff/shop/books/{id}/facts",
			// Offline book sales (19 Dec, V123): the sales, receipts, CSV, cash summary and void
			"GET /api/v1/staff/shop/offline-sales",
			"GET /api/v1/staff/shop/offline-sales.csv",
			"GET /api/v1/staff/shop/offline-sales/cash-summary",
			"GET /api/v1/staff/shop/offline-sales/price",
			"GET /api/v1/staff/shop/offline-sales/staff",
			"GET /api/v1/staff/shop/offline-sales/{id}",
			"GET /api/v1/staff/shop/offline-sales/{id}/receipt.pdf",
			"POST /api/v1/staff/shop/offline-sales",
			"POST /api/v1/staff/shop/offline-sales/{id}/void",
			// Client round (23 Dec): returns, deletes, courier slips and the sidebar counts
			"POST /api/v1/staff/shop/offline-sales/{id}/returns",
			"GET /api/v1/staff/shop/offline-sales/{id}/delete-preview",
			"DELETE /api/v1/staff/shop/offline-sales/{id}",
			"POST /api/v1/staff/shop/orders/{id}/returns",
			"POST /api/v1/staff/shop/orders/{id}/reverse-payment",
			"GET /api/v1/staff/shop/orders/{id}/delete-preview",
			"DELETE /api/v1/staff/shop/orders/{id}",
			"GET /api/v1/staff/shop/slips",
			"GET /api/v1/staff/shop/attention",
			// Success stories (V125, 23 Dec)
			"GET /api/v1/public/success-stories",
			"GET /api/v1/public/success-stories/{id}/photo",
			"GET /api/v1/staff/success-stories",
			"GET /api/v1/staff/success-stories/{id}",
			"POST /api/v1/staff/success-stories",
			"PUT /api/v1/staff/success-stories/{id}",
			"PUT /api/v1/staff/success-stories/{id}/photo",
			"DELETE /api/v1/staff/success-stories/{id}/photo",
			"GET /api/v1/staff/success-stories/{id}/photo",
			"POST /api/v1/staff/success-stories/{id}/publish",
			"POST /api/v1/staff/success-stories/{id}/hide",
			"POST /api/v1/staff/success-stories/order",
			"DELETE /api/v1/staff/success-stories/{id}",
			// Blog post view count (18 Dec): public, no sign-in
			"POST /api/v1/public/blog/posts/{id}/view",
			"GET /api/v1/staff/shop/overview",
			"POST /api/v1/accounting/entries/{id}/void", "DELETE /api/v1/accounting/entries/{id}");

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private CapturingEmailSender emails;

	@Autowired
	private ObjectMapper json;

	@Test
	void theAuditLogListsNewestFirst() throws Exception {
		String phone = uniquePhone();
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		jdbc.update("""
				INSERT INTO users (id, phone, email, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, ?, 'MASTER_ADMIN', 'ACTIVE', now(), now())
				""", UUID.randomUUID(), phone, uniqueEmail(), passwords.encode("password1"));
		// The table is append-only, so each run's row is dated later than every earlier run's.
		UUID newest = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO audit_log (id, actor_user_id, action, entity_type, entity_id, created_at)
				VALUES (?, NULL, 'TEST_ORDER', 'TEST', ?, now() + interval '100 years')
				""", UUID.randomUUID(), newest);

		mockMvc.perform(get("/api/v1/audit-log").header("Authorization", "Bearer " + token(phone)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.content[0].entityId").value(newest.toString()));
	}

	@Test
	void auditedActionsRecordActorActionAndEntity() throws Exception {
		String phone = uniquePhone();
		String email = uniqueEmail();
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		UUID masterId = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO users (id, phone, email, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, ?, 'MASTER_ADMIN', 'ACTIVE', now(), now())
				""", masterId, phone, email, passwords.encode("password1"));
		String access = token(phone);

		MvcResult created = mockMvc.perform(post("/api/v1/students").header("Authorization", "Bearer " + access)
			.contentType(MediaType.APPLICATION_JSON)
			.content(account(uniquePhone(), uniqueEmail())))
			.andExpect(status().isCreated())
			.andReturn();
		UUID studentId = UUID.fromString(field(created, "id"));
		assertAudit(jdbc, AuditRecorder.ACTIVATION_CODE_ISSUED, masterId, studentId);

		mockMvc.perform(patch("/api/v1/students/" + studentId + "/status").header("Authorization", "Bearer " + access)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"status\":\"INACTIVE\"}"))
			.andExpect(status().isNoContent());
		assertAudit(jdbc, AuditRecorder.USER_SUSPENDED, masterId, studentId);

		mockMvc.perform(patch("/api/v1/students/" + studentId + "/status").header("Authorization", "Bearer " + access)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"status\":\"ACTIVE\"}"))
			.andExpect(status().isNoContent());
		assertAudit(jdbc, AuditRecorder.USER_RESTORED, masterId, studentId);

		mockMvc.perform(delete("/api/v1/students/" + studentId).header("Authorization", "Bearer " + access))
			.andExpect(status().isNoContent());
		assertAudit(jdbc, AuditRecorder.USER_DELETED, masterId, studentId);

		String resetEmail = uniqueEmail();
		mockMvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"fullName":"Reset User","phone":"%s","email":"%s","password":"password1"}
					""".formatted(uniquePhone(), resetEmail)))
			.andExpect(status().isCreated());
		mockMvc.perform(post("/api/v1/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"" + resetEmail + "\"}")).andExpect(status().isOk());
		mockMvc.perform(post("/api/v1/auth/reset-password").contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"code":"%s","password":"password2"}
					""".formatted(emails.latestReset(resetEmail))))
			.andExpect(status().isNoContent());
		UUID resetUser = jdbc.queryForObject("select id from users where email = ?", UUID.class, resetEmail);
		Integer resets = jdbc.queryForObject("""
				select count(*) from audit_log
				where action = ? and entity_id = ? and actor_user_id is null
				""", Integer.class, AuditRecorder.PASSWORD_RESET, resetUser);
		assertThat(resets).isEqualTo(1);
	}

	@Test
	void openApiMatchesImplementedEndpoints() throws Exception {
		MvcResult result = mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk()).andReturn();
		JsonNode paths = json.readTree(result.getResponse().getContentAsString()).get("paths");
		Set<String> operations = new java.util.HashSet<>();
		paths.properties().forEach(path -> path.getValue().properties()
			.forEach(method -> operations.add(method.getKey().toUpperCase() + " " + path.getKey())));
		assertThat(operations).isEqualTo(API_OPERATIONS);
	}

	private static void assertAudit(JdbcTemplate jdbc, String action, UUID actor, UUID entity) {
		Integer count = jdbc.queryForObject("""
				select count(*) from audit_log
				where action = ? and actor_user_id = ? and entity_id = ? and entity_type = 'USER'
				""", Integer.class, action, actor, entity);
		assertThat(count).isEqualTo(1);
	}

	private String token(String phone) throws Exception {
		MvcResult result = mockMvc.perform(post("/api/v1/auth/login").header("X-Client-Type", "mobile")
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"identifier":"%s","password":"password1"}
					""".formatted(phone)))
			.andExpect(status().isOk())
			.andReturn();
		return field(result, "accessToken");
	}

	private String field(MvcResult result, String name) throws Exception {
		String body = result.getResponse().getContentAsString();
		String marker = "\"" + name + "\":\"";
		int start = body.indexOf(marker) + marker.length();
		return body.substring(start, body.indexOf('"', start));
	}

	private static String account(String phone, String email) {
		return """
				{"fullName":"Audit User","phone":"%s","email":"%s"}
				""".formatted(phone, email);
	}

	private static String uniquePhone() {
		int suffix = java.util.concurrent.ThreadLocalRandom.current().nextInt(100000000, 999999999);
		return "+8801" + suffix;
	}

	private static String uniqueEmail() {
		return "user-" + UUID.randomUUID() + "@example.com";
	}


	/** A request body with a roll number nobody has yet: onboarding requires one. */
	private static String rollBody() {
		return "{\"rollNo\":\"" + java.util.concurrent.ThreadLocalRandom.current().nextLong(100_000_000L, 999_999_999L) + "\"}";
	}
}
