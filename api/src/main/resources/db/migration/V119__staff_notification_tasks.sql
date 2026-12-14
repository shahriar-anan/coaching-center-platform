-- A staff notification about a task (review a form, approve a payment, pack an order) carries the task's key. When anyone
-- finishes the task, every copy gets done_at and is marked read (docs/notifications/PLAN.md).
ALTER TABLE staff_notifications ADD COLUMN task_key VARCHAR(80) NULL;
ALTER TABLE staff_notifications ADD COLUMN done_at TIMESTAMPTZ NULL;
CREATE INDEX staff_notifications_open_task_idx ON staff_notifications (task_key) WHERE task_key IS NOT NULL AND done_at IS NULL;
