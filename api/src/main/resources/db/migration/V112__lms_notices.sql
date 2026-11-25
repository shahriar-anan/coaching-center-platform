-- Course notices and the new-class job (plan section 12, contracts section 7). Additive: no existing row or kind changes.
--
-- A course notice names its course, and for a class its item, so the inbox can link to them. The kinds themselves are already in
-- student_notices_kind_check (V108).
ALTER TABLE student_notices
    ADD COLUMN lms_course_id UUID NULL REFERENCES lms_courses (id),
    ADD COLUMN lms_item_id UUID NULL REFERENCES lms_items (id);

CREATE INDEX student_notices_lms_course_idx ON student_notices (lms_course_id) WHERE lms_course_id IS NOT NULL;

-- The last run of each course job. The new-class notices look at the items that opened since the last run.
CREATE TABLE lms_job_runs (
    job         VARCHAR(40) PRIMARY KEY,
    ran_at      TIMESTAMPTZ NOT NULL
);
