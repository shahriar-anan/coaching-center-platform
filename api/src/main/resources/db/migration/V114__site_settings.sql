-- Site-wide settings the Master Admin changes from the admin panel (12 Dec 2026). One row per setting.
-- The first is the homepage video: a YouTube video id and the title YouTube gave it.
CREATE TABLE site_settings (
    setting_key  VARCHAR(64) PRIMARY KEY,
    value        TEXT NOT NULL,
    updated_by   UUID NULL REFERENCES users (id),
    updated_at   TIMESTAMPTZ NOT NULL
);
