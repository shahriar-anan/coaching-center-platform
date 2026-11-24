-- Online courses, foundation (docs/courses/course-feature-plan.md section 5; contracts.md sections 6 and 7). Additive only: the
-- previous release runs on this schema, no table is dropped, no existing row changes.
--
-- Every check constraint that is changed is re-created from its last definition in the migrations, so no kind that exists today
-- is lost:
--   live_exam_grants_source_check, last defined in V84: ORDER, MANUAL, BUNDLE, OFFLINE
--   student_notices_kind_check, last defined in V97 (32 kinds, copied below)
--   exam_outbound_mail_kind_check, last defined in V84 (18 kinds, copied below)
--   payment_edits_kind_check, last defined in V106: FEE, CLASS, DIRECT, OTHER
-- The staff notification kinds have no check constraint (a fixed list in code), so nothing changes for them.

-- ---------------------------------------------------------------------------------------------------------------- catalogue

CREATE TABLE lms_categories (
    id              UUID PRIMARY KEY,
    title_en        VARCHAR(200) NOT NULL,
    title_bn        VARCHAR(200) NOT NULL,
    position        INT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ NULL
);

CREATE TABLE lms_instructors (
    id                  UUID PRIMARY KEY,
    name_en             VARCHAR(200) NOT NULL,
    name_bn             VARCHAR(200) NOT NULL,
    bio_en              TEXT NOT NULL DEFAULT '',
    bio_bn              TEXT NOT NULL DEFAULT '',
    photo_stored_name   VARCHAR(255) NULL,
    user_id             UUID NULL REFERENCES users (id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    archived_at         TIMESTAMPTZ NULL
);

-- Uploaded PDFs and images of courses (the stored name is the key the file path uses).
CREATE TABLE lms_files (
    id              UUID PRIMARY KEY,
    stored_name     VARCHAR(255) NOT NULL UNIQUE,
    original_name   VARCHAR(500) NOT NULL,
    content_type    VARCHAR(255) NOT NULL,
    byte_size       BIGINT NOT NULL,
    kind            VARCHAR(16) NOT NULL,
    uploaded_by     UUID NULL REFERENCES users (id),
    uploaded_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT lms_files_kind_check CHECK (kind IN ('PDF', 'IMAGE')),
    CONSTRAINT lms_files_size_check CHECK (byte_size >= 0)
);

-- ----------------------------------------------------------------------------------------------------------------- courses

-- The live draft and the staged draft are whole course documents (LmsCourseDraft). The columns beside them are the fields the
-- lists read, copied on every save.
CREATE TABLE lms_courses (
    id                  UUID PRIMARY KEY,
    status              VARCHAR(16) NOT NULL,
    live_draft          JSONB NOT NULL,
    staged_draft        JSONB NULL,
    staged_by           UUID NULL REFERENCES users (id),
    staged_at           TIMESTAMPTZ NULL,
    published_at        TIMESTAMPTZ NULL,
    published_by        UUID NULL REFERENCES users (id),
    title_en            VARCHAR(300) NOT NULL,
    title_bn            VARCHAR(300) NOT NULL,
    category_id         UUID NULL REFERENCES lms_categories (id),
    price               NUMERIC(12,2) NOT NULL DEFAULT 0,
    popular             BOOLEAN NOT NULL DEFAULT FALSE,
    created_by          UUID NOT NULL REFERENCES users (id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    version             BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT lms_courses_status_check CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    CONSTRAINT lms_courses_price_check CHECK (price >= 0)
);

CREATE INDEX lms_courses_status_idx ON lms_courses (status);
CREATE INDEX lms_courses_category_idx ON lms_courses (category_id);

CREATE TABLE lms_change_log (
    id              UUID PRIMARY KEY,
    course_id       UUID NOT NULL REFERENCES lms_courses (id),
    changes         JSONB NOT NULL,
    published_by    UUID NOT NULL REFERENCES users (id),
    published_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX lms_change_log_course_idx ON lms_change_log (course_id, published_at DESC);

-- An index of every item that was ever live. Progress, questions and exam grants point here, so a removed item keeps its rows
-- (plan section 9). The item's own content stays in the course draft.
CREATE TABLE lms_items (
    id                  UUID PRIMARY KEY,
    course_id           UUID NOT NULL REFERENCES lms_courses (id),
    section_id          UUID NOT NULL,
    kind                VARCHAR(16) NOT NULL,
    free                BOOLEAN NOT NULL DEFAULT FALSE,
    available_from      TIMESTAMPTZ NULL,
    duration_minutes    INT NULL,
    exam_id             UUID NULL,
    module_id           UUID NULL,
    first_live_at       TIMESTAMPTZ NULL,
    removed_at          TIMESTAMPTZ NULL,
    CONSTRAINT lms_items_kind_check CHECK (kind IN ('CLASS', 'EXAM', 'MATERIAL')),
    CONSTRAINT lms_items_duration_check CHECK (duration_minutes IS NULL OR duration_minutes >= 0)
);

CREATE INDEX lms_items_course_idx ON lms_items (course_id);

-- ------------------------------------------------------------------------------------------------------------ enrolments

CREATE TABLE lms_enrolments (
    id                  UUID PRIMARY KEY,
    course_id           UUID NOT NULL REFERENCES lms_courses (id),
    student_id          UUID NOT NULL REFERENCES users (id),
    source              VARCHAR(16) NOT NULL,
    plan                VARCHAR(16) NOT NULL,
    option_id           UUID NULL,
    list_price          NUMERIC(12,2) NOT NULL,
    discount_percent    INT NULL,
    agreed_total        NUMERIC(12,2) NOT NULL,
    started_at          TIMESTAMPTZ NOT NULL,
    access_ends_at      TIMESTAMPTZ NULL,
    revoked_at          TIMESTAMPTZ NULL,
    revoked_by          UUID NULL REFERENCES users (id),
    revoke_reason       VARCHAR(500) NULL,
    extended_by         UUID NULL REFERENCES users (id),
    extended_at         TIMESTAMPTZ NULL,
    batch_id            UUID NULL REFERENCES offline_batches (id),
    created_by          UUID NOT NULL REFERENCES users (id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    version             BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT lms_enrolments_source_check CHECK (source IN ('ORDER', 'MANUAL', 'BATCH')),
    CONSTRAINT lms_enrolments_plan_check CHECK (plan IN ('FULL', 'INSTALMENT', 'CUSTOM', 'FREE')),
    CONSTRAINT lms_enrolments_money_check CHECK (list_price >= 0 AND agreed_total >= 0),
    CONSTRAINT lms_enrolments_discount_check CHECK (discount_percent IS NULL OR discount_percent BETWEEN 0 AND 100)
);

-- One live enrolment per student and course. A revoked one does not count.
CREATE UNIQUE INDEX lms_enrolments_one_live_idx ON lms_enrolments (student_id, course_id) WHERE revoked_at IS NULL;
CREATE INDEX lms_enrolments_course_idx ON lms_enrolments (course_id);

CREATE TABLE lms_instalments (
    id              UUID PRIMARY KEY,
    enrolment_id    UUID NOT NULL REFERENCES lms_enrolments (id) ON DELETE CASCADE,
    seq             INT NOT NULL,
    amount          NUMERIC(12,2) NOT NULL,
    due_on          DATE NOT NULL,
    CONSTRAINT lms_instalments_seq_check CHECK (seq BETWEEN 1 AND 24),
    CONSTRAINT lms_instalments_amount_check CHECK (amount > 0),
    CONSTRAINT lms_instalments_enrolment_seq_key UNIQUE (enrolment_id, seq)
);

-- An SSLCommerz order. One open (INITIATED) order per student and course: a new one cancels the old.
CREATE TABLE lms_orders (
    id              UUID PRIMARY KEY,
    student_id      UUID NOT NULL REFERENCES users (id),
    course_id       UUID NOT NULL REFERENCES lms_courses (id),
    enrolment_id    UUID NULL REFERENCES lms_enrolments (id),
    purpose         VARCHAR(16) NOT NULL,
    option_id       UUID NULL,
    amount          NUMERIC(12,2) NOT NULL,
    list_price      NUMERIC(12,2) NOT NULL,
    currency        VARCHAR(3) NOT NULL DEFAULT 'BDT',
    method          VARCHAR(16) NOT NULL DEFAULT 'SSLCOMMERZ',
    tran_id         VARCHAR(64) NOT NULL UNIQUE,
    status          VARCHAR(16) NOT NULL,
    val_id          VARCHAR(64) NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT lms_orders_purpose_check CHECK (purpose IN ('FULL', 'INSTALMENT', 'BALANCE')),
    CONSTRAINT lms_orders_amount_check CHECK (amount > 0),
    CONSTRAINT lms_orders_currency_check CHECK (currency = 'BDT'),
    CONSTRAINT lms_orders_method_check CHECK (method = 'SSLCOMMERZ'),
    CONSTRAINT lms_orders_status_check CHECK (status IN ('INITIATED', 'SUCCEEDED', 'FAILED', 'CANCELLED'))
);

CREATE UNIQUE INDEX lms_orders_one_initiated_idx ON lms_orders (student_id, course_id) WHERE status = 'INITIATED';
CREATE INDEX lms_orders_enrolment_idx ON lms_orders (enrolment_id);

-- Every money row against an enrolment: online (order id) or an office payment. A refund is a payment with refund set.
CREATE TABLE lms_payments (
    id                  UUID PRIMARY KEY,
    enrolment_id        UUID NOT NULL REFERENCES lms_enrolments (id),
    order_id            UUID NULL REFERENCES lms_orders (id),
    amount              NUMERIC(12,2) NOT NULL,
    method              VARCHAR(16) NOT NULL,
    reference           VARCHAR(120) NULL,
    paid_on             DATE NOT NULL,
    receipt_no          VARCHAR(40) NOT NULL UNIQUE,
    note                TEXT NULL,
    refund              BOOLEAN NOT NULL DEFAULT FALSE,
    recorded_by         UUID NULL REFERENCES users (id),
    recorded_by_role    VARCHAR(16) NULL,
    review_status       VARCHAR(16) NOT NULL DEFAULT 'NONE',
    reviewed_by         UUID NULL REFERENCES users (id),
    reviewed_at         TIMESTAMPTZ NULL,
    voided_at           TIMESTAMPTZ NULL,
    voided_by           UUID NULL REFERENCES users (id),
    void_reason         VARCHAR(500) NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT lms_payments_amount_check CHECK (amount > 0),
    CONSTRAINT lms_payments_method_check CHECK (method IN ('SSLCOMMERZ', 'CASH', 'BKASH', 'NAGAD', 'ROCKET', 'BANK')),
    CONSTRAINT lms_payments_recorded_role_check CHECK (recorded_by_role IS NULL
        OR recorded_by_role IN ('MASTER_ADMIN', 'SYSTEM_ADMIN', 'INSTRUCTOR')),
    CONSTRAINT lms_payments_review_check CHECK (review_status IN ('NONE', 'TO_REVIEW', 'REVIEWED'))
);

CREATE INDEX lms_payments_enrolment_idx ON lms_payments (enrolment_id);
CREATE INDEX lms_payments_review_idx ON lms_payments (review_status) WHERE review_status = 'TO_REVIEW';

-- The live enrolment's course grants point at the enrolment that made them (section 6, rule 5).
ALTER TABLE live_exam_grants ADD COLUMN lms_enrolment_id UUID NULL REFERENCES lms_enrolments (id);
CREATE INDEX live_exam_grants_lms_enrolment_idx ON live_exam_grants (lms_enrolment_id) WHERE lms_enrolment_id IS NOT NULL;

-- ------------------------------------------------------------------------------------------------- progress, Q&A, reviews

-- Seconds watched are the merged ranges of the item, as a JSON array of [from, to] pairs.
CREATE TABLE lms_progress (
    student_id          UUID NOT NULL REFERENCES users (id),
    item_id             UUID NOT NULL REFERENCES lms_items (id),
    course_id           UUID NOT NULL REFERENCES lms_courses (id),
    seconds             JSONB NOT NULL DEFAULT '[]'::jsonb,
    done                BOOLEAN NOT NULL DEFAULT FALSE,
    done_at             TIMESTAMPTZ NULL,
    last_opened_at      TIMESTAMPTZ NULL,
    PRIMARY KEY (student_id, item_id)
);

CREATE INDEX lms_progress_course_idx ON lms_progress (course_id, student_id);

CREATE TABLE lms_questions (
    id              UUID PRIMARY KEY,
    course_id       UUID NOT NULL REFERENCES lms_courses (id),
    item_id         UUID NOT NULL REFERENCES lms_items (id),
    student_id      UUID NOT NULL REFERENCES users (id),
    body            VARCHAR(1000) NOT NULL,
    hidden          BOOLEAN NOT NULL DEFAULT FALSE,
    hidden_by       UUID NULL REFERENCES users (id),
    hidden_at       TIMESTAMPTZ NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ NULL,
    CONSTRAINT lms_questions_body_check CHECK (char_length(body) BETWEEN 1 AND 1000)
);

CREATE INDEX lms_questions_item_idx ON lms_questions (item_id, created_at DESC);
CREATE INDEX lms_questions_course_idx ON lms_questions (course_id, created_at DESC);

CREATE TABLE lms_answers (
    id              UUID PRIMARY KEY,
    question_id     UUID NOT NULL REFERENCES lms_questions (id),
    author_id       UUID NOT NULL REFERENCES users (id),
    author_role     VARCHAR(16) NOT NULL,
    body            TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT lms_answers_role_check CHECK (author_role IN ('MASTER_ADMIN', 'SYSTEM_ADMIN', 'INSTRUCTOR'))
);

CREATE INDEX lms_answers_question_idx ON lms_answers (question_id, created_at);

CREATE TABLE lms_reviews (
    id              UUID PRIMARY KEY,
    course_id       UUID NOT NULL REFERENCES lms_courses (id),
    student_id      UUID NOT NULL REFERENCES users (id),
    rating          SMALLINT NOT NULL,
    comment         TEXT NULL,
    status          VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    featured        BOOLEAN NOT NULL DEFAULT FALSE,
    moderated_by    UUID NULL REFERENCES users (id),
    moderated_at    TIMESTAMPTZ NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT lms_reviews_rating_check CHECK (rating BETWEEN 1 AND 5),
    CONSTRAINT lms_reviews_status_check CHECK (status IN ('PENDING', 'APPROVED', 'HIDDEN')),
    CONSTRAINT lms_reviews_course_student_key UNIQUE (course_id, student_id)
);

CREATE INDEX lms_reviews_course_status_idx ON lms_reviews (course_id, status);

CREATE TABLE lms_favourites (
    student_id      UUID NOT NULL REFERENCES users (id),
    course_id       UUID NOT NULL REFERENCES lms_courses (id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (student_id, course_id)
);

CREATE TABLE lms_announcements (
    id              UUID PRIMARY KEY,
    course_id       UUID NOT NULL REFERENCES lms_courses (id),
    title_en        VARCHAR(300) NOT NULL,
    title_bn        VARCHAR(300) NOT NULL,
    body_en         TEXT NOT NULL,
    body_bn         TEXT NOT NULL,
    created_by      UUID NOT NULL REFERENCES users (id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX lms_announcements_course_idx ON lms_announcements (course_id, created_at DESC);

-- ----------------------------------------------------------------------------------- check constraints of existing tables

ALTER TABLE live_exam_grants DROP CONSTRAINT live_exam_grants_source_check;
ALTER TABLE live_exam_grants ADD CONSTRAINT live_exam_grants_source_check CHECK (
    source IN ('ORDER', 'MANUAL', 'BUNDLE', 'OFFLINE', 'COURSE')
);

ALTER TABLE student_notices DROP CONSTRAINT student_notices_kind_check;
ALTER TABLE student_notices ADD CONSTRAINT student_notices_kind_check CHECK (
    kind IN (
        'EXAM_REMINDER', 'EXAM_STARTING_SOON', 'EXAM_OPEN', 'PURCHASE_GRANTED', 'EXAM_PUBLISHED',
        'RETAKE_AVAILABLE', 'ANNOUNCEMENT', 'MCQ_SCORE', 'WRITTEN_RESULT', 'EXAM_UPDATED',
        'EXAM_TIME_CHANGED', 'ACCESS_GRANTED', 'RETAKE_DECLINED',
        'INSTALLMENT_PAYMENT_RECEIVED', 'INSTALLMENT_DUE_SOON', 'INSTALLMENT_OVERDUE',
        'INSTALLMENT_PAYMENT_VOIDED', 'INSTALLMENT_SCHEDULE_CHANGED',
        'ADMISSION_CHANGES_REQUESTED', 'ADMISSION_APPROVED', 'ADMISSION_UPDATED', 'ADMISSION_CLOSED',
        'OFFLINE_FEE_RECEIVED', 'OFFLINE_FEE_VOIDED', 'OFFLINE_FEE_DUE_SOON', 'OFFLINE_FEE_DUE_TODAY',
        'OFFLINE_FEE_OVERDUE', 'BATCH_ROUTINE_UPDATED', 'ADMISSION_JOIN_CODE', 'ADMISSION_BATCH_ADDED',
        'OFFLINE_RESULT_PUBLISHED', 'OFFLINE_RESULT_UPDATED',
        'COURSE_ENROLLED', 'COURSE_PAYMENT_RECEIVED', 'COURSE_INSTALMENT_DUE_SOON', 'COURSE_INSTALMENT_DUE_TODAY',
        'COURSE_INSTALMENT_OVERDUE', 'COURSE_LOCKED', 'COURSE_UNLOCKED', 'COURSE_ACCESS_ENDING', 'COURSE_NEW_ITEM',
        'COURSE_QA_ANSWERED', 'COURSE_ANNOUNCEMENT'
    )
);

ALTER TABLE exam_outbound_mail DROP CONSTRAINT exam_outbound_mail_kind_check;
ALTER TABLE exam_outbound_mail ADD CONSTRAINT exam_outbound_mail_kind_check CHECK (
    kind IN (
        'PAYMENT_RECEIPT', 'EXAM_TIME', 'HOUR_BEFORE', 'REFUND', 'PURCHASE_NOTICE',
        'INSTALLMENT_RECEIPT', 'INSTALLMENT_DUE_SOON', 'INSTALLMENT_OVERDUE',
        'INSTALLMENT_PAYMENT_VOIDED', 'INSTALLMENT_SCHEDULE_CHANGED',
        'ADMISSION_APPROVED', 'ADMISSION_CHANGES_REQUESTED', 'ADMISSION_UPDATED', 'ADMISSION_CLOSED',
        'OFFLINE_FEE_RECEIPT', 'OFFLINE_FEE_DUE_SOON', 'OFFLINE_FEE_DUE_TODAY', 'OFFLINE_FEE_OVERDUE',
        'COURSE_RECEIPT', 'COURSE_INSTALMENT_DUE_SOON', 'COURSE_INSTALMENT_OVERDUE', 'COURSE_LOCKED'
    )
);

ALTER TABLE payment_edits DROP CONSTRAINT payment_edits_kind_check;
ALTER TABLE payment_edits ADD CONSTRAINT payment_edits_kind_check CHECK (kind IN ('FEE', 'CLASS', 'DIRECT', 'OTHER', 'COURSE'));
