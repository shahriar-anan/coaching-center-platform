-- Online courses, money (docs/courses/course-feature-plan.md section 7; contracts.md section 3, money and access). Agent M.
-- Additive only: the previous release runs on this schema, no table is dropped, no existing row changes.

-- What the student was quoted at checkout, fixed when the order is made: the option's resolved parts (JSON, the same shape as the
-- enrolment's parts) and the discount percent in force. The enrolment made by the payment takes them as they are, so a later
-- price or option change never changes what was paid for.
ALTER TABLE lms_orders ADD COLUMN parts JSONB NULL;
ALTER TABLE lms_orders ADD COLUMN discount_percent INT NULL;
ALTER TABLE lms_orders ADD CONSTRAINT lms_orders_discount_check
    CHECK (discount_percent IS NULL OR discount_percent BETWEEN 0 AND 100);

-- Receipt numbers for course payments, CR-<year>-<number> (the number is unique; the year is the Dhaka year of the payment).
CREATE SEQUENCE lms_receipt_seq START 1;
