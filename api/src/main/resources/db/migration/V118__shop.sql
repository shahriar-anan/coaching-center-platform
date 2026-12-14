-- The bookstore (13 Dec 2026, docs/bookstore): printed books sold online, paid online or cash on delivery, sent by courier or picked up
-- at the centre. New shop_* tables: the old Phase 2 book tables (books, book_categories, book_orders, payments) stay as they are,
-- because exam purchases and Finance still read the payments table.
-- pg_trgm gives the typo-tolerant search (word_similarity on shop_books.search_text).
-- student_notices_kind_check is redefined below: copied from its last definition (V108), plus the six bookstore kinds.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ------------------------------------------------------------------------------------------------------------ catalogue

CREATE TABLE shop_categories (
    id              UUID PRIMARY KEY,
    title_en        VARCHAR(200) NOT NULL,
    title_bn        VARCHAR(200) NOT NULL,
    position        INT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ NULL
);

-- "Useful for" tags: BJS, Bar Council, Judiciary and so on. A book has any number of them.
CREATE TABLE shop_tags (
    id              UUID PRIMARY KEY,
    title_en        VARCHAR(200) NOT NULL,
    title_bn        VARCHAR(200) NOT NULL,
    position        INT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ NULL
);

CREATE TABLE shop_writers (
    id              UUID PRIMARY KEY,
    name_en         VARCHAR(200) NOT NULL,
    name_bn         VARCHAR(200) NOT NULL,
    about_en        VARCHAR(2000) NULL,
    about_bn        VARCHAR(2000) NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ NULL
);

CREATE TABLE shop_books (
    id                    UUID PRIMARY KEY,
    title                 VARCHAR(300) NOT NULL,
    subtitle              VARCHAR(300) NULL,
    language              VARCHAR(8) NOT NULL DEFAULT 'BN',
    category_id           UUID NULL REFERENCES shop_categories (id),
    publisher             VARCHAR(200) NULL,
    edition               VARCHAR(100) NULL,
    published_year        INT NULL,
    updated_upto          VARCHAR(200) NULL,
    pages                 INT NULL,
    isbn                  VARCHAR(20) NULL,
    description           TEXT NULL,
    contents              TEXT NULL,
    aliases               VARCHAR(1000) NULL,
    list_price            NUMERIC(12,2) NOT NULL DEFAULT 0,
    sale_price            NUMERIC(12,2) NULL,
    sale_starts_at        TIMESTAMPTZ NULL,
    sale_ends_at          TIMESTAMPTZ NULL,
    student_price         NUMERIC(12,2) NULL,
    cover_stored_name     VARCHAR(255) NULL,
    cover_content_type    VARCHAR(100) NULL,
    cover_byte_size       BIGINT NULL,
    sample_stored_name    VARCHAR(255) NULL,
    sample_original_name  VARCHAR(255) NULL,
    sample_byte_size      BIGINT NULL,
    weight_grams          INT NULL,
    own                   BOOLEAN NOT NULL DEFAULT FALSE,
    stock_qty             INT NULL,
    manual_in_stock       BOOLEAN NOT NULL DEFAULT TRUE,
    low_stock_level       INT NULL,
    status                VARCHAR(16) NOT NULL DEFAULT 'DRAFT',
    published_at          TIMESTAMPTZ NULL,
    search_text           TEXT NOT NULL DEFAULT '',
    created_by            UUID NULL REFERENCES users (id),
    updated_by            UUID NULL REFERENCES users (id),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at            TIMESTAMPTZ NULL,
    CONSTRAINT shop_books_status_check CHECK (status IN ('DRAFT', 'PUBLISHED', 'HIDDEN')),
    CONSTRAINT shop_books_language_check CHECK (language IN ('BN', 'EN', 'BOTH')),
    CONSTRAINT shop_books_price_check CHECK (list_price >= 0 AND (sale_price IS NULL OR sale_price >= 0)
        AND (student_price IS NULL OR student_price >= 0)),
    CONSTRAINT shop_books_stock_check CHECK (stock_qty IS NULL OR stock_qty >= 0)
);

CREATE INDEX shop_books_search_idx ON shop_books USING gin (search_text gin_trgm_ops);
CREATE INDEX shop_books_status_idx ON shop_books (status, published_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX shop_books_category_idx ON shop_books (category_id) WHERE deleted_at IS NULL;
CREATE INDEX shop_books_isbn_idx ON shop_books (isbn) WHERE isbn IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE shop_book_writers (
    book_id         UUID NOT NULL REFERENCES shop_books (id),
    writer_id       UUID NOT NULL REFERENCES shop_writers (id),
    position        INT NOT NULL DEFAULT 0,
    PRIMARY KEY (book_id, writer_id)
);

CREATE INDEX shop_book_writers_writer_idx ON shop_book_writers (writer_id);

CREATE TABLE shop_book_tags (
    book_id         UUID NOT NULL REFERENCES shop_books (id),
    tag_id          UUID NOT NULL REFERENCES shop_tags (id),
    PRIMARY KEY (book_id, tag_id)
);

CREATE INDEX shop_book_tags_tag_idx ON shop_book_tags (tag_id);

CREATE TABLE shop_book_images (
    id              UUID PRIMARY KEY,
    book_id         UUID NOT NULL REFERENCES shop_books (id),
    stored_name     VARCHAR(255) NOT NULL,
    content_type    VARCHAR(100) NOT NULL,
    byte_size       BIGINT NOT NULL,
    position        INT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX shop_book_images_book_idx ON shop_book_images (book_id, position);

-- A set is sold at its own fixed price; buying one takes stock from each of its books.
CREATE TABLE shop_sets (
    id              UUID PRIMARY KEY,
    title_en        VARCHAR(200) NOT NULL,
    title_bn        VARCHAR(200) NOT NULL,
    description_en  VARCHAR(2000) NULL,
    description_bn  VARCHAR(2000) NULL,
    price           NUMERIC(12,2) NOT NULL DEFAULT 0,
    status          VARCHAR(16) NOT NULL DEFAULT 'DRAFT',
    position        INT NOT NULL DEFAULT 0,
    created_by      UUID NULL REFERENCES users (id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ NULL,
    CONSTRAINT shop_sets_status_check CHECK (status IN ('DRAFT', 'PUBLISHED', 'HIDDEN')),
    CONSTRAINT shop_sets_price_check CHECK (price >= 0)
);

CREATE TABLE shop_set_books (
    set_id          UUID NOT NULL REFERENCES shop_sets (id),
    book_id         UUID NOT NULL REFERENCES shop_books (id),
    position        INT NOT NULL DEFAULT 0,
    PRIMARY KEY (set_id, book_id)
);

CREATE INDEX shop_set_books_book_idx ON shop_set_books (book_id);

-- Discount campaigns: a percent or a fixed amount off the list price, over everything, a category, a tag, a writer or picked books.
CREATE TABLE shop_discounts (
    id              UUID PRIMARY KEY,
    title           VARCHAR(200) NOT NULL,
    kind            VARCHAR(8) NOT NULL,
    value           NUMERIC(12,2) NOT NULL,
    scope           VARCHAR(16) NOT NULL,
    target_id       UUID NULL,
    starts_at       TIMESTAMPTZ NULL,
    ends_at         TIMESTAMPTZ NULL,
    active          BOOLEAN NOT NULL DEFAULT TRUE,
    created_by      UUID NULL REFERENCES users (id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ NULL,
    CONSTRAINT shop_discounts_kind_check CHECK (kind IN ('PERCENT', 'FIXED')),
    CONSTRAINT shop_discounts_scope_check CHECK (scope IN ('ALL', 'CATEGORY', 'TAG', 'WRITER', 'BOOKS')),
    CONSTRAINT shop_discounts_value_check CHECK (value > 0)
);

CREATE TABLE shop_discount_books (
    discount_id     UUID NOT NULL REFERENCES shop_discounts (id),
    book_id         UUID NOT NULL REFERENCES shop_books (id),
    PRIMARY KEY (discount_id, book_id)
);

-- ------------------------------------------------------------------------------------------------------------ storefront

CREATE TABLE shop_sections (
    id              UUID PRIMARY KEY,
    kind            VARCHAR(16) NOT NULL,
    title_en        VARCHAR(200) NOT NULL,
    title_bn        VARCHAR(200) NOT NULL,
    target_id       UUID NULL,
    max_items       INT NOT NULL DEFAULT 12,
    visible         BOOLEAN NOT NULL DEFAULT FALSE,
    starts_at       TIMESTAMPTZ NULL,
    ends_at         TIMESTAMPTZ NULL,
    position        INT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ NULL,
    CONSTRAINT shop_sections_kind_check CHECK (kind IN ('MANUAL', 'NEW', 'BEST', 'SALE', 'OWN', 'CATEGORY', 'TAG', 'SETS')),
    CONSTRAINT shop_sections_items_check CHECK (max_items BETWEEN 4 AND 24)
);

CREATE TABLE shop_section_books (
    section_id      UUID NOT NULL REFERENCES shop_sections (id),
    book_id         UUID NOT NULL REFERENCES shop_books (id),
    position        INT NOT NULL DEFAULT 0,
    PRIMARY KEY (section_id, book_id)
);

CREATE TABLE shop_banners (
    id                  UUID PRIMARY KEY,
    title_en            VARCHAR(200) NOT NULL,
    title_bn            VARCHAR(200) NOT NULL,
    subtitle_en         VARCHAR(300) NULL,
    subtitle_bn         VARCHAR(300) NULL,
    image_stored_name   VARCHAR(255) NOT NULL,
    image_content_type  VARCHAR(100) NOT NULL,
    image_byte_size     BIGINT NOT NULL,
    link_url            VARCHAR(500) NULL,
    visible             BOOLEAN NOT NULL DEFAULT FALSE,
    starts_at           TIMESTAMPTZ NULL,
    ends_at             TIMESTAMPTZ NULL,
    position            INT NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at          TIMESTAMPTZ NULL
);

-- What people searched for and found nothing: the admin sees it to add books or other names.
CREATE TABLE shop_search_misses (
    query           VARCHAR(100) PRIMARY KEY,
    count           INT NOT NULL DEFAULT 1,
    last_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------------------------------------ orders

CREATE TABLE shop_couriers (
    id              UUID PRIMARY KEY,
    name            VARCHAR(100) NOT NULL,
    tracking_url    VARCHAR(500) NULL,
    active          BOOLEAN NOT NULL DEFAULT TRUE,
    position        INT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ NULL
);

CREATE SEQUENCE shop_order_no_seq START 1;

CREATE TABLE shop_orders (
    id                  UUID PRIMARY KEY,
    order_no            BIGINT NOT NULL DEFAULT nextval('shop_order_no_seq'),
    order_code          VARCHAR(16) NOT NULL,
    user_id             UUID NOT NULL REFERENCES users (id),
    status              VARCHAR(20) NOT NULL,
    delivery_kind       VARCHAR(8) NOT NULL,
    payment_kind        VARCHAR(8) NOT NULL,
    recipient_name      VARCHAR(200) NULL,
    phone               VARCHAR(32) NULL,
    district            VARCHAR(100) NULL,
    area                VARCHAR(200) NULL,
    address_line        VARCHAR(500) NULL,
    note                VARCHAR(500) NULL,
    subtotal            NUMERIC(12,2) NOT NULL,
    list_total          NUMERIC(12,2) NOT NULL,
    delivery_fee        NUMERIC(12,2) NOT NULL,
    total               NUMERIC(12,2) NOT NULL,
    paid                NUMERIC(12,2) NOT NULL DEFAULT 0,
    due                 NUMERIC(12,2) NOT NULL,
    courier_id          UUID NULL REFERENCES shop_couriers (id),
    tracking_code       VARCHAR(100) NULL,
    phone_confirmed     BOOLEAN NOT NULL DEFAULT FALSE,
    cash_received_at    TIMESTAMPTZ NULL,
    cash_received_by    UUID NULL REFERENCES users (id),
    cancel_reason       VARCHAR(500) NULL,
    refund_amount       NUMERIC(12,2) NULL,
    refund_note         VARCHAR(500) NULL,
    stock_taken         BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at          TIMESTAMPTZ NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT shop_orders_code_unique UNIQUE (order_code),
    CONSTRAINT shop_orders_no_unique UNIQUE (order_no),
    CONSTRAINT shop_orders_status_check CHECK (status IN ('AWAITING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED',
        'DELIVERED', 'READY_FOR_PICKUP', 'COLLECTED', 'CANCELLED', 'RETURNED', 'EXPIRED')),
    CONSTRAINT shop_orders_delivery_check CHECK (delivery_kind IN ('INSIDE', 'OUTSIDE', 'PICKUP')),
    CONSTRAINT shop_orders_payment_check CHECK (payment_kind IN ('ONLINE', 'COD', 'PICKUP')),
    CONSTRAINT shop_orders_money_check CHECK (subtotal >= 0 AND delivery_fee >= 0 AND total >= 0 AND paid >= 0 AND due >= 0
        AND (refund_amount IS NULL OR refund_amount >= 0))
);

CREATE INDEX shop_orders_user_idx ON shop_orders (user_id, created_at DESC);
CREATE INDEX shop_orders_status_idx ON shop_orders (status, created_at DESC);

CREATE TABLE shop_order_items (
    id              UUID PRIMARY KEY,
    order_id        UUID NOT NULL REFERENCES shop_orders (id),
    book_id         UUID NULL REFERENCES shop_books (id),
    set_id          UUID NULL REFERENCES shop_sets (id),
    title           VARCHAR(300) NOT NULL,
    unit_price      NUMERIC(12,2) NOT NULL,
    list_price      NUMERIC(12,2) NOT NULL,
    qty             INT NOT NULL,
    line_total      NUMERIC(12,2) NOT NULL,
    CONSTRAINT shop_order_items_one_check CHECK ((book_id IS NULL) <> (set_id IS NULL)),
    CONSTRAINT shop_order_items_qty_check CHECK (qty BETWEEN 1 AND 20)
);

CREATE INDEX shop_order_items_order_idx ON shop_order_items (order_id);
CREATE INDEX shop_order_items_book_idx ON shop_order_items (book_id) WHERE book_id IS NOT NULL;
CREATE INDEX shop_order_items_set_idx ON shop_order_items (set_id) WHERE set_id IS NOT NULL;

CREATE TABLE shop_order_events (
    id              UUID PRIMARY KEY,
    order_id        UUID NOT NULL REFERENCES shop_orders (id),
    kind            VARCHAR(32) NOT NULL,
    status          VARCHAR(20) NULL,
    note            VARCHAR(1000) NULL,
    created_by      UUID NULL REFERENCES users (id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX shop_order_events_order_idx ON shop_order_events (order_id, created_at);

-- One row per SSLCommerz attempt: the whole order, or only the delivery fee for cash on delivery with an advance.
CREATE TABLE shop_payments (
    id              UUID PRIMARY KEY,
    order_id        UUID NOT NULL REFERENCES shop_orders (id),
    tran_id         VARCHAR(64) NOT NULL,
    purpose         VARCHAR(16) NOT NULL,
    amount          NUMERIC(12,2) NOT NULL,
    status          VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    val_id          VARCHAR(100) NULL,
    method          VARCHAR(64) NULL,
    raw_json        TEXT NULL,
    paid_at         TIMESTAMPTZ NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT shop_payments_tran_unique UNIQUE (tran_id),
    CONSTRAINT shop_payments_purpose_check CHECK (purpose IN ('FULL', 'DELIVERY_FEE')),
    CONSTRAINT shop_payments_status_check CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED')),
    CONSTRAINT shop_payments_amount_check CHECK (amount > 0)
);

CREATE INDEX shop_payments_order_idx ON shop_payments (order_id);
CREATE INDEX shop_payments_paid_idx ON shop_payments (paid_at) WHERE status = 'PAID';

-- Every change of a counted stock, with the count after it.
CREATE TABLE shop_stock_moves (
    id              UUID PRIMARY KEY,
    book_id         UUID NOT NULL REFERENCES shop_books (id),
    delta           INT NOT NULL,
    after_qty       INT NOT NULL,
    reason          VARCHAR(16) NOT NULL,
    order_id        UUID NULL REFERENCES shop_orders (id),
    note            VARCHAR(500) NULL,
    created_by      UUID NULL REFERENCES users (id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT shop_stock_moves_reason_check CHECK (reason IN ('RECEIVED', 'DAMAGED', 'CORRECTION', 'ORDER', 'CANCEL', 'RETURN',
        'START')),
    CONSTRAINT shop_stock_moves_after_check CHECK (after_qty >= 0)
);

CREATE INDEX shop_stock_moves_book_idx ON shop_stock_moves (book_id, created_at DESC);

CREATE TABLE shop_cod_blocks (
    id              UUID PRIMARY KEY,
    user_id         UUID NULL REFERENCES users (id),
    phone           VARCHAR(32) NULL,
    reason          VARCHAR(500) NOT NULL,
    created_by      UUID NULL REFERENCES users (id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ NULL,
    CONSTRAINT shop_cod_blocks_who_check CHECK (user_id IS NOT NULL OR phone IS NOT NULL)
);

-- ------------------------------------------------------------------------------------------------------------ engagement

CREATE TABLE shop_reviews (
    id              UUID PRIMARY KEY,
    book_id         UUID NOT NULL REFERENCES shop_books (id),
    user_id         UUID NOT NULL REFERENCES users (id),
    rating          INT NOT NULL,
    body            VARCHAR(2000) NULL,
    status          VARCHAR(16) NOT NULL,
    featured        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT shop_reviews_one_unique UNIQUE (book_id, user_id),
    CONSTRAINT shop_reviews_rating_check CHECK (rating BETWEEN 1 AND 5),
    CONSTRAINT shop_reviews_status_check CHECK (status IN ('PENDING', 'APPROVED', 'HIDDEN'))
);

CREATE INDEX shop_reviews_book_idx ON shop_reviews (book_id, status);

CREATE TABLE shop_wishlist (
    user_id         UUID NOT NULL REFERENCES users (id),
    book_id         UUID NOT NULL REFERENCES shop_books (id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, book_id)
);

CREATE TABLE shop_stock_alerts (
    user_id         UUID NOT NULL REFERENCES users (id),
    book_id         UUID NOT NULL REFERENCES shop_books (id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    notified_at     TIMESTAMPTZ NULL,
    PRIMARY KEY (user_id, book_id)
);

CREATE INDEX shop_stock_alerts_waiting_idx ON shop_stock_alerts (book_id) WHERE notified_at IS NULL;

-- ------------------------------------------------------------------------------------------------------------ notices

ALTER TABLE student_notices
    ADD COLUMN shop_order_id UUID NULL REFERENCES shop_orders (id),
    ADD COLUMN shop_book_id UUID NULL REFERENCES shop_books (id);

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
        'COURSE_QA_ANSWERED', 'COURSE_ANNOUNCEMENT',
        'BOOK_ORDER_CONFIRMED', 'BOOK_ORDER_SHIPPED', 'BOOK_ORDER_READY', 'BOOK_ORDER_DELIVERED', 'BOOK_ORDER_CANCELLED',
        'BOOK_BACK_IN_STOCK'
    )
);

CREATE INDEX student_notices_shop_order_idx ON student_notices (shop_order_id) WHERE shop_order_id IS NOT NULL;
