-- Blog comments (13 Dec 2026). Signed-in users comment on a published post; a comment shows at once. Staff can hide it (and show
-- it again) or delete it. One level of replies: a reply's parent is always a top-level comment of the same post.
-- A deleted comment (by its author or by staff) keeps its row with deleted_at set; deleting a top-level comment takes its replies
-- off the page too.
CREATE TABLE blog_comments (
    id          UUID PRIMARY KEY,
    post_id     UUID          NOT NULL REFERENCES blog_posts (id),
    parent_id   UUID          NULL REFERENCES blog_comments (id),
    author_id   UUID          NOT NULL REFERENCES users (id),
    body        VARCHAR(2000) NOT NULL,
    status      VARCHAR(16)   NOT NULL DEFAULT 'VISIBLE',
    hidden_by   UUID          NULL REFERENCES users (id),
    hidden_at   TIMESTAMPTZ   NULL,
    deleted_by  UUID          NULL REFERENCES users (id),
    deleted_at  TIMESTAMPTZ   NULL,
    created_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT blog_comments_status_check CHECK (status IN ('VISIBLE', 'HIDDEN')),
    CONSTRAINT blog_comments_not_own_parent CHECK (parent_id IS NULL OR parent_id <> id)
);

-- The post page: top-level comments newest first, then the replies of those comments.
CREATE INDEX blog_comments_post_idx ON blog_comments (post_id, created_at DESC) WHERE deleted_at IS NULL AND parent_id IS NULL;
CREATE INDEX blog_comments_parent_idx ON blog_comments (parent_id, created_at) WHERE deleted_at IS NULL;
-- The staff list, newest first, and the per-author rate limit.
CREATE INDEX blog_comments_created_idx ON blog_comments (created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX blog_comments_author_idx ON blog_comments (author_id, created_at);
