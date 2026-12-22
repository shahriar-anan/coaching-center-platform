-- Success stories (docs/success-stories/PLAN.md, built 23 Dec 2026): staff-written stories of former students (judges, advocates
-- and others) for the homepage collage and the /success-stories page. Bangla is required; English is optional and falls back to
-- Bangla on screen. The photo lives in the file store as two re-encoded JPEGs (full and thumb); only their stored names are kept.
CREATE TABLE success_stories (
    id                  UUID PRIMARY KEY,
    track               VARCHAR(8)    NOT NULL DEFAULT 'BJS',
    name_bn             VARCHAR(120)  NOT NULL,
    name_en             VARCHAR(120)  NULL,
    title_bn            VARCHAR(120)  NOT NULL,
    title_en            VARCHAR(120)  NULL,
    exam_bn             VARCHAR(80)   NULL,
    exam_en             VARCHAR(80)   NULL,
    result_year         SMALLINT      NULL,
    merit_rank          INTEGER       NULL,
    quote_bn            VARCHAR(240)  NULL,
    quote_en            VARCHAR(240)  NULL,
    story_bn            TEXT          NULL,
    story_en            TEXT          NULL,
    photo_stored_name   VARCHAR(64)   NULL,
    thumb_stored_name   VARCHAR(64)   NULL,
    photo_byte_size     BIGINT        NULL,
    thumb_byte_size     BIGINT        NULL,
    photo_focus_x       SMALLINT      NOT NULL DEFAULT 50,
    photo_focus_y       SMALLINT      NOT NULL DEFAULT 30,
    published           BOOLEAN       NOT NULL DEFAULT FALSE,
    published_at        TIMESTAMPTZ   NULL,
    consent_at          TIMESTAMPTZ   NULL,
    consent_by          UUID          NULL REFERENCES users (id),
    position            INTEGER       NOT NULL DEFAULT 0,
    created_by          UUID          NULL REFERENCES users (id),
    updated_by          UUID          NULL REFERENCES users (id),
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
    deleted_at          TIMESTAMPTZ   NULL,
    CONSTRAINT success_stories_track_check CHECK (track IN ('BJS', 'BAR', 'OTHER')),
    CONSTRAINT success_stories_year_check CHECK (result_year IS NULL OR result_year BETWEEN 1990 AND 2100),
    CONSTRAINT success_stories_rank_check CHECK (merit_rank IS NULL OR merit_rank BETWEEN 1 AND 99999),
    CONSTRAINT success_stories_focus_check CHECK (photo_focus_x BETWEEN 0 AND 100 AND photo_focus_y BETWEEN 0 AND 100),
    CONSTRAINT success_stories_photo_pair_check CHECK ((photo_stored_name IS NULL) = (thumb_stored_name IS NULL)),
    CONSTRAINT success_stories_publish_check CHECK (NOT published OR (photo_stored_name IS NOT NULL AND consent_at IS NOT NULL))
);

CREATE INDEX success_stories_public_idx ON success_stories (position, created_at)
    WHERE deleted_at IS NULL AND published;
