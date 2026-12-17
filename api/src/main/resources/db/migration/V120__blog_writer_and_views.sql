-- Optional writer name on articles, and a view count (client UI changes, Dec 2026).
ALTER TABLE blog_posts ADD COLUMN writer_name VARCHAR(120) NULL;
ALTER TABLE blog_posts ADD COLUMN view_count BIGINT NOT NULL DEFAULT 0;
