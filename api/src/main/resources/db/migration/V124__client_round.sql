-- Client round, 22 Dec 2026 (docs/client-round/PLAN.md): offline sale discount and courier details, returns and refunds,
-- deletes with a snapshot, reversed online payments, new stock reasons.

-- 1. Offline sales: whole-sale discount and courier details. Existing sales get subtotal = total and no discount.
ALTER TABLE shop_offline_sales
    ADD COLUMN subtotal              NUMERIC(12,2) NULL,
    ADD COLUMN sale_discount         NUMERIC(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN sale_discount_percent NUMERIC(5,2)  NULL,
    ADD COLUMN ship_by_courier       BOOLEAN       NOT NULL DEFAULT FALSE,
    ADD COLUMN ship_name             VARCHAR(120)  NULL,
    ADD COLUMN ship_phone            VARCHAR(32)   NULL,
    ADD COLUMN ship_district         VARCHAR(60)   NULL,
    ADD COLUMN ship_area             VARCHAR(120)  NULL,
    ADD COLUMN ship_address          VARCHAR(300)  NULL,
    ADD COLUMN courier_id            UUID          NULL REFERENCES shop_couriers (id),
    ADD COLUMN collect_amount        NUMERIC(12,2) NULL;
-- subtotal stays nullable on purpose: the previous API (the rollback jar) inserts sales without it. Null = no whole-sale discount,
-- read as coalesce(subtotal, total).
UPDATE shop_offline_sales SET subtotal = total;
ALTER TABLE shop_offline_sales ADD CONSTRAINT shop_offline_sales_discount_check CHECK (
    sale_discount >= 0
    AND ((subtotal IS NULL AND sale_discount = 0)
         OR (subtotal IS NOT NULL AND sale_discount <= subtotal AND total = subtotal - sale_discount))
    AND (sale_discount_percent IS NULL OR (sale_discount_percent > 0 AND sale_discount_percent <= 100)));
ALTER TABLE shop_offline_sales ADD CONSTRAINT shop_offline_sales_courier_check CHECK (
    NOT ship_by_courier OR (ship_name IS NOT NULL AND ship_phone IS NOT NULL AND ship_district IS NOT NULL
        AND ship_address IS NOT NULL AND collect_amount IS NOT NULL AND collect_amount >= 0));

-- 2. Deletes: rows that point at a sale or an order go with it (lines, events, payments) or lose the link (stock moves, notices).
ALTER TABLE shop_offline_sale_items DROP CONSTRAINT shop_offline_sale_items_sale_id_fkey,
    ADD CONSTRAINT shop_offline_sale_items_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES shop_offline_sales (id) ON DELETE CASCADE;
ALTER TABLE shop_stock_moves DROP CONSTRAINT shop_stock_moves_offline_sale_id_fkey,
    ADD CONSTRAINT shop_stock_moves_offline_sale_id_fkey FOREIGN KEY (offline_sale_id) REFERENCES shop_offline_sales (id) ON DELETE SET NULL;
ALTER TABLE shop_stock_moves DROP CONSTRAINT shop_stock_moves_order_id_fkey,
    ADD CONSTRAINT shop_stock_moves_order_id_fkey FOREIGN KEY (order_id) REFERENCES shop_orders (id) ON DELETE SET NULL;
ALTER TABLE shop_order_items DROP CONSTRAINT shop_order_items_order_id_fkey,
    ADD CONSTRAINT shop_order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES shop_orders (id) ON DELETE CASCADE;
ALTER TABLE shop_order_events DROP CONSTRAINT shop_order_events_order_id_fkey,
    ADD CONSTRAINT shop_order_events_order_id_fkey FOREIGN KEY (order_id) REFERENCES shop_orders (id) ON DELETE CASCADE;
ALTER TABLE shop_payments DROP CONSTRAINT shop_payments_order_id_fkey,
    ADD CONSTRAINT shop_payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES shop_orders (id) ON DELETE CASCADE;
ALTER TABLE student_notices DROP CONSTRAINT student_notices_shop_order_id_fkey,
    ADD CONSTRAINT student_notices_shop_order_id_fkey FOREIGN KEY (shop_order_id) REFERENCES shop_orders (id) ON DELETE SET NULL;

-- 3. Returns and refunds, for an offline sale or an online order.
CREATE TABLE shop_returns (
    id              UUID PRIMARY KEY,
    offline_sale_id UUID NULL REFERENCES shop_offline_sales (id) ON DELETE CASCADE,
    order_id        UUID NULL REFERENCES shop_orders (id) ON DELETE CASCADE,
    reason          VARCHAR(24) NOT NULL,
    note            VARCHAR(500) NULL,
    refund_amount   NUMERIC(12,2) NOT NULL DEFAULT 0,
    refund_method   VARCHAR(16) NULL,
    refunded_on     DATE NOT NULL,
    created_by      UUID NOT NULL REFERENCES users (id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT shop_returns_one_check CHECK ((offline_sale_id IS NULL) <> (order_id IS NULL)),
    CONSTRAINT shop_returns_reason_check CHECK (reason IN ('CUSTOMER_RETURNED', 'COURIER_FAILED', 'PAYMENT_FAILED', 'DAMAGED', 'OTHER')),
    CONSTRAINT shop_returns_refund_check CHECK (refund_amount >= 0 AND (refund_amount = 0 OR refund_method IS NOT NULL)),
    CONSTRAINT shop_returns_method_check CHECK (refund_method IS NULL
        OR refund_method IN ('CASH', 'BKASH', 'NAGAD', 'CARD', 'BANK', 'SSLCOMMERZ', 'OTHER'))
);
CREATE INDEX shop_returns_sale_idx ON shop_returns (offline_sale_id);
CREATE INDEX shop_returns_order_idx ON shop_returns (order_id);
CREATE INDEX shop_returns_day_idx ON shop_returns (refunded_on);

CREATE TABLE shop_return_items (
    id              UUID PRIMARY KEY,
    return_id       UUID NOT NULL REFERENCES shop_returns (id) ON DELETE CASCADE,
    book_id         UUID NULL REFERENCES shop_books (id),
    set_id          UUID NULL REFERENCES shop_sets (id),
    offline_item_id UUID NULL REFERENCES shop_offline_sale_items (id) ON DELETE CASCADE,
    title           VARCHAR(300) NOT NULL,
    qty             INT NOT NULL,
    restock         BOOLEAN NOT NULL,
    CONSTRAINT shop_return_items_one_check CHECK ((book_id IS NULL) <> (set_id IS NULL)),
    CONSTRAINT shop_return_items_qty_check CHECK (qty BETWEEN 1 AND 999)
);
CREATE INDEX shop_return_items_return_idx ON shop_return_items (return_id);

-- 4. What a delete removed, for the Master Admin's records.
CREATE TABLE shop_deleted_records (
    id              UUID PRIMARY KEY,
    kind            VARCHAR(16) NOT NULL,
    record_id       UUID NOT NULL,
    code            VARCHAR(16) NOT NULL,
    total           NUMERIC(12,2) NOT NULL,
    stock_returned  BOOLEAN NOT NULL,
    snapshot        JSONB NOT NULL,
    deleted_by      UUID NOT NULL REFERENCES users (id),
    deleted_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT shop_deleted_records_kind_check CHECK (kind IN ('OFFLINE_SALE', 'ONLINE_ORDER'))
);
CREATE INDEX shop_deleted_records_record_idx ON shop_deleted_records (record_id);

-- 5. An online payment marked as reversed (the money did not stay with the shop).
ALTER TABLE shop_payments DROP CONSTRAINT shop_payments_status_check;
ALTER TABLE shop_payments ADD CONSTRAINT shop_payments_status_check
    CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REVERSED'));
ALTER TABLE shop_payments
    ADD COLUMN reversed_at  TIMESTAMPTZ NULL,
    ADD COLUMN reversed_by  UUID NULL REFERENCES users (id),
    ADD COLUMN reverse_note VARCHAR(500) NULL;

-- 6. Stock move reasons: lost copies, offline returns, and deletes.
ALTER TABLE shop_stock_moves DROP CONSTRAINT shop_stock_moves_reason_check;
ALTER TABLE shop_stock_moves ADD CONSTRAINT shop_stock_moves_reason_check CHECK (reason IN ('RECEIVED', 'DAMAGED', 'CORRECTION', 'LOST',
    'ORDER', 'CANCEL', 'RETURN', 'START', 'OFFLINE_SALE', 'OFFLINE_VOID', 'OFFLINE_RETURN', 'SALE_DELETED', 'ORDER_DELETED'));
