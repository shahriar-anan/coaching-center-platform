-- Optional categories for blog posts (client UI changes, Dec 2026). A flat list the Master Admin keeps; a post has at most one
-- category and may have none. Deleting a category leaves its posts without one.
CREATE TABLE blog_categories (
    id          UUID PRIMARY KEY,
    name_en     VARCHAR(80)  NOT NULL,
    name_bn     VARCHAR(80)  NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX blog_categories_name_en_idx ON blog_categories (lower(name_en));

ALTER TABLE blog_posts ADD COLUMN category_id UUID NULL REFERENCES blog_categories (id) ON DELETE SET NULL;

CREATE INDEX blog_posts_category_idx ON blog_posts (category_id) WHERE category_id IS NOT NULL;
