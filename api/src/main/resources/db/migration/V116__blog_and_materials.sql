-- Blog and Materials (docs/ui-overhaul/blog-materials-plan.md).
--
-- blog_posts: written articles (ARTICLE) and YouTube video posts (VIDEO). A post is written in one language (EN or BN). An
-- article needs its main content; a video needs its YouTube id and has no main content. The cover image lives in the file
-- store; only its stored name is kept here.
CREATE TABLE blog_posts (
    id                  UUID PRIMARY KEY,
    kind                VARCHAR(8)   NOT NULL,
    language            VARCHAR(2)   NOT NULL,
    title               VARCHAR(300) NOT NULL,
    summary             VARCHAR(600) NULL,
    body                TEXT         NULL,
    youtube_id          VARCHAR(16)  NULL,
    cover_stored_name   VARCHAR(64)  NULL,
    cover_content_type  VARCHAR(64)  NULL,
    cover_byte_size     BIGINT       NULL,
    status              VARCHAR(16)  NOT NULL DEFAULT 'DRAFT',
    pinned              BOOLEAN      NOT NULL DEFAULT FALSE,
    published_at        TIMESTAMPTZ  NULL,
    created_by          UUID         NULL REFERENCES users (id),
    updated_by          UUID         NULL REFERENCES users (id),
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    deleted_at          TIMESTAMPTZ  NULL,
    CONSTRAINT blog_posts_kind_check CHECK (kind IN ('ARTICLE', 'VIDEO')),
    CONSTRAINT blog_posts_language_check CHECK (language IN ('EN', 'BN')),
    CONSTRAINT blog_posts_status_check CHECK (status IN ('DRAFT', 'PUBLISHED', 'HIDDEN')),
    CONSTRAINT blog_posts_article_check CHECK (kind <> 'ARTICLE' OR (youtube_id IS NULL AND (status = 'DRAFT' OR body IS NOT NULL))),
    CONSTRAINT blog_posts_video_check CHECK (kind <> 'VIDEO' OR (youtube_id IS NOT NULL AND body IS NULL AND cover_stored_name IS NULL))
);

CREATE INDEX blog_posts_public_idx ON blog_posts (pinned DESC, published_at DESC)
    WHERE deleted_at IS NULL AND status = 'PUBLISHED';

-- One like per voter per post. The voter key is "u:<user id>" for a signed-in user (so the like follows the account) and
-- "b:<browser id>" for a visitor. ip_hash (a hash of the network address) is kept only to rate-limit.
CREATE TABLE blog_likes (
    post_id     UUID        NOT NULL REFERENCES blog_posts (id),
    voter_key   VARCHAR(80) NOT NULL,
    ip_hash     VARCHAR(64) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, voter_key)
);

CREATE INDEX blog_likes_ip_idx ON blog_likes (ip_hash, created_at);

-- Materials: PDFs with a title and description in both languages, grouped by topic. A material can be saved as a draft with no
-- PDF yet; it cannot be published without one.
CREATE TABLE site_material_topics (
    id          UUID PRIMARY KEY,
    title_en    VARCHAR(200) NOT NULL,
    title_bn    VARCHAR(200) NOT NULL,
    position    INTEGER      NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    deleted_at  TIMESTAMPTZ  NULL
);

CREATE TABLE site_materials (
    id              UUID PRIMARY KEY,
    topic_id        UUID         NULL REFERENCES site_material_topics (id),
    title_en        VARCHAR(300) NOT NULL,
    title_bn        VARCHAR(300) NOT NULL,
    description_en  VARCHAR(2000) NULL,
    description_bn  VARCHAR(2000) NULL,
    stored_name     VARCHAR(64)  NULL,
    original_name   VARCHAR(255) NULL,
    content_type    VARCHAR(64)  NULL,
    byte_size       BIGINT       NULL,
    status          VARCHAR(16)  NOT NULL DEFAULT 'DRAFT',
    position        INTEGER      NOT NULL DEFAULT 0,
    published_at    TIMESTAMPTZ  NULL,
    created_by      UUID         NULL REFERENCES users (id),
    updated_by      UUID         NULL REFERENCES users (id),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ  NULL,
    CONSTRAINT site_materials_status_check CHECK (status IN ('DRAFT', 'PUBLISHED', 'HIDDEN')),
    CONSTRAINT site_materials_file_check CHECK (status = 'DRAFT' OR stored_name IS NOT NULL)
);

CREATE INDEX site_materials_public_idx ON site_materials (topic_id, position)
    WHERE deleted_at IS NULL AND status = 'PUBLISHED';
