-- Course categories may nest, as exam categories do (plan 5 Dec 2026, D1). Every existing category stays a root: no data change.
ALTER TABLE lms_categories ADD COLUMN parent_id UUID NULL REFERENCES lms_categories (id);

CREATE INDEX lms_categories_parent_idx ON lms_categories (parent_id, position) WHERE deleted_at IS NULL;
