-- Offline book sales: a sale, its lines, and the stock moves they make
-- (docs/staff-library/PLAN.md).
CREATE SEQUENCE shop_offline_sale_no_seq START 1;

CREATE TABLE shop_offline_sales (
    id              UUID PRIMARY KEY,
    sale_no         BIGINT NOT NULL,
    sale_code       VARCHAR(16) NOT NULL,
    sold_on         DATE NOT NULL,
    buyer_name      VARCHAR(120) NULL,
    buyer_phone     VARCHAR(32) NULL,
    payment_method  VARCHAR(16) NOT NULL,
    note            VARCHAR(500) NULL,
    list_total      NUMERIC(12,2) NOT NULL,
    total           NUMERIC(12,2) NOT NULL,
    item_count      INT NOT NULL,
    created_by      UUID NOT NULL REFERENCES users (id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    voided_at       TIMESTAMPTZ NULL,
    voided_by       UUID NULL REFERENCES users (id),
    void_reason     VARCHAR(500) NULL,
    CONSTRAINT shop_offline_sales_code_unique UNIQUE (sale_code),
    CONSTRAINT shop_offline_sales_method_check CHECK (payment_method IN ('CASH', 'BKASH', 'NAGAD', 'CARD', 'OTHER')),
    CONSTRAINT shop_offline_sales_total_check CHECK (total >= 0 AND list_total >= 0 AND item_count > 0),
    CONSTRAINT shop_offline_sales_void_check CHECK (
        (voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL)
        OR (voided_at IS NOT NULL AND voided_by IS NOT NULL AND void_reason IS NOT NULL))
);

CREATE INDEX shop_offline_sales_sold_idx ON shop_offline_sales (sold_on DESC, created_at DESC);
CREATE INDEX shop_offline_sales_staff_idx ON shop_offline_sales (created_by, sold_on);

CREATE TABLE shop_offline_sale_items (
    id              UUID PRIMARY KEY,
    sale_id         UUID NOT NULL REFERENCES shop_offline_sales (id),
    book_id         UUID NULL REFERENCES shop_books (id),
    set_id          UUID NULL REFERENCES shop_sets (id),
    title           VARCHAR(300) NOT NULL,
    qty             INT NOT NULL,
    unit_price      NUMERIC(12,2) NOT NULL,
    list_price      NUMERIC(12,2) NOT NULL,
    line_total      NUMERIC(12,2) NOT NULL,
    position        INT NOT NULL,
    CONSTRAINT shop_offline_sale_items_one_check CHECK ((book_id IS NULL) <> (set_id IS NULL)),
    CONSTRAINT shop_offline_sale_items_qty_check CHECK (qty BETWEEN 1 AND 999),
    CONSTRAINT shop_offline_sale_items_price_check CHECK (unit_price >= 0 AND list_price >= 0 AND line_total >= 0)
);

CREATE INDEX shop_offline_sale_items_sale_idx ON shop_offline_sale_items (sale_id, position);
CREATE INDEX shop_offline_sale_items_book_idx ON shop_offline_sale_items (book_id);
CREATE INDEX shop_offline_sale_items_set_idx ON shop_offline_sale_items (set_id);

ALTER TABLE shop_stock_moves ADD COLUMN offline_sale_id UUID NULL REFERENCES shop_offline_sales (id);
ALTER TABLE shop_stock_moves DROP CONSTRAINT shop_stock_moves_reason_check;
ALTER TABLE shop_stock_moves ADD CONSTRAINT shop_stock_moves_reason_check CHECK (reason IN ('RECEIVED', 'DAMAGED', 'CORRECTION',
    'ORDER', 'CANCEL', 'RETURN', 'START', 'OFFLINE_SALE', 'OFFLINE_VOID'));
