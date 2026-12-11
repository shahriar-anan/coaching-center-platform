package com.coachingcenter.api.lms.staff;

/**
 * The audit actions of the staff course area. They live here, not in {@code AuditRecorder}, so the course agents do not share one file.
 * Every staff write is audited (contracts section 7).
 */
final class LmsStaffAudit {

	static final String CATEGORY = "LMS_CATEGORY";

	static final String CATEGORY_CREATED = "LMS_CATEGORY_CREATED";

	static final String CATEGORY_UPDATED = "LMS_CATEGORY_UPDATED";

	static final String CATEGORY_ORDER_CHANGED = "LMS_CATEGORY_ORDER_CHANGED";

	static final String CATEGORY_DELETED = "LMS_CATEGORY_DELETED";

	static final String INSTRUCTOR = "LMS_INSTRUCTOR";

	static final String INSTRUCTOR_CREATED = "LMS_INSTRUCTOR_CREATED";

	static final String INSTRUCTOR_UPDATED = "LMS_INSTRUCTOR_UPDATED";

	static final String FILE = "LMS_FILE";

	static final String FILE_UPLOADED = "LMS_FILE_UPLOADED";

	static final String COURSE = "LMS_COURSE";

	static final String COURSE_CREATED = "LMS_COURSE_CREATED";

	static final String COURSE_DRAFT_SAVED = "LMS_COURSE_DRAFT_SAVED";

	static final String COURSE_STAGED = "LMS_COURSE_STAGED";

	static final String COURSE_STAGE_DISCARDED = "LMS_COURSE_STAGE_DISCARDED";

	static final String COURSE_PUBLISHED = "LMS_COURSE_PUBLISHED";

	static final String COURSE_CHANGES_PUBLISHED = "LMS_COURSE_CHANGES_PUBLISHED";

	static final String COURSE_ARCHIVED = "LMS_COURSE_ARCHIVED";

	static final String COURSE_RESTORED = "LMS_COURSE_RESTORED";

	static final String COURSE_DELETED = "LMS_COURSE_DELETED";

	static final String PACKAGE = "LMS_PACKAGE";

	static final String PACKAGE_CREATED = "LMS_PACKAGE_CREATED";

	static final String PACKAGE_UPDATED = "LMS_PACKAGE_UPDATED";

	static final String PACKAGE_PUBLISHED = "LMS_PACKAGE_PUBLISHED";

	static final String PACKAGE_UNPUBLISHED = "LMS_PACKAGE_UNPUBLISHED";

	static final String PACKAGE_DELETED = "LMS_PACKAGE_DELETED";

	static final String PACKAGE_ORDER_CHANGED = "LMS_PACKAGE_ORDER_CHANGED";

	private LmsStaffAudit() {
	}

}
