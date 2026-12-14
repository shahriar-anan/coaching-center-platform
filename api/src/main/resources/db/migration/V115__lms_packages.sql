-- Course packages (plan docs/courses/course-packages-plan.md, 12 Dec 2026): several published courses sold together at one price.
-- Paying for a package makes one enrolment per course, each with its course's own access length; the amount is split over the
-- courses by list price.

CREATE TABLE lms_packages (
    id                  UUID PRIMARY KEY,
    category_id         UUID NULL REFERENCES lms_categories (id),
    title_en            VARCHAR(300) NOT NULL,
    title_bn            VARCHAR(300) NOT NULL,
    description_en      TEXT NOT NULL DEFAULT '',
    description_bn      TEXT NOT NULL DEFAULT '',
    cover_url           VARCHAR(500) NULL,
    price               NUMERIC(12,2) NOT NULL,
    discount_percent    INT NULL,
    discount_ends_at    TIMESTAMPTZ NULL,
    popular             BOOLEAN NOT NULL DEFAULT FALSE,
    status              VARCHAR(16) NOT NULL DEFAULT 'DRAFT',
    position            INT NOT NULL DEFAULT 0,
    published_at        TIMESTAMPTZ NULL,
    created_by          UUID NOT NULL REFERENCES users (id),
    updated_by          UUID NULL REFERENCES users (id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at          TIMESTAMPTZ NULL,
    CONSTRAINT lms_packages_status_check CHECK (status IN ('DRAFT', 'PUBLISHED')),
    CONSTRAINT lms_packages_price_check CHECK (price > 0),
    CONSTRAINT lms_packages_discount_check CHECK (discount_percent IS NULL OR discount_percent BETWEEN 1 AND 100)
);

CREATE INDEX lms_packages_status_idx ON lms_packages (status) WHERE deleted_at IS NULL;
CREATE INDEX lms_packages_category_idx ON lms_packages (category_id) WHERE deleted_at IS NULL;

-- The courses of a package, in the order the package shows them.
CREATE TABLE lms_package_courses (
    package_id      UUID NOT NULL REFERENCES lms_packages (id) ON DELETE CASCADE,
    course_id       UUID NOT NULL REFERENCES lms_courses (id),
    position        INT NOT NULL DEFAULT 0,
    PRIMARY KEY (package_id, course_id)
);

CREATE INDEX lms_package_courses_course_idx ON lms_package_courses (course_id);

-- A student's purchase of a package: always the full amount, by SSLCommerz. The amount and the list price are fixed when it is made.
CREATE TABLE lms_package_orders (
    id                  UUID PRIMARY KEY,
    student_id          UUID NOT NULL REFERENCES users (id),
    package_id          UUID NOT NULL REFERENCES lms_packages (id),
    amount              NUMERIC(12,2) NOT NULL,
    list_price          NUMERIC(12,2) NOT NULL,
    discount_percent    INT NULL,
    -- How the amount is split over the courses, fixed when the order is made: [{courseId, listPrice, amount}, ...].
    parts               JSONB NOT NULL,
    currency            VARCHAR(3) NOT NULL DEFAULT 'BDT',
    method              VARCHAR(16) NOT NULL DEFAULT 'SSLCOMMERZ',
    tran_id             VARCHAR(64) NOT NULL UNIQUE,
    status              VARCHAR(16) NOT NULL,
    val_id              VARCHAR(64) NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT lms_package_orders_amount_check CHECK (amount > 0),
    CONSTRAINT lms_package_orders_currency_check CHECK (currency = 'BDT'),
    CONSTRAINT lms_package_orders_method_check CHECK (method = 'SSLCOMMERZ'),
    CONSTRAINT lms_package_orders_discount_check CHECK (discount_percent IS NULL OR discount_percent BETWEEN 0 AND 100),
    CONSTRAINT lms_package_orders_status_check CHECK (status IN ('INITIATED', 'SUCCEEDED', 'FAILED', 'CANCELLED'))
);

CREATE UNIQUE INDEX lms_package_orders_one_initiated_idx ON lms_package_orders (student_id, package_id) WHERE status = 'INITIATED';
CREATE INDEX lms_package_orders_package_idx ON lms_package_orders (package_id);

-- An enrolment a package made, and the payments of it.
ALTER TABLE lms_enrolments ADD COLUMN package_order_id UUID NULL REFERENCES lms_package_orders (id);
ALTER TABLE lms_enrolments DROP CONSTRAINT lms_enrolments_source_check;
ALTER TABLE lms_enrolments ADD CONSTRAINT lms_enrolments_source_check CHECK (source IN ('ORDER', 'MANUAL', 'BATCH', 'PACKAGE'));
CREATE INDEX lms_enrolments_package_order_idx ON lms_enrolments (package_order_id) WHERE package_order_id IS NOT NULL;

ALTER TABLE lms_payments ADD COLUMN package_order_id UUID NULL REFERENCES lms_package_orders (id);
CREATE INDEX lms_payments_package_order_idx ON lms_payments (package_order_id) WHERE package_order_id IS NOT NULL;
