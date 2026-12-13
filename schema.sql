-- VYRO schema for Neon Postgres. Run the whole file in the Neon SQL Editor.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'subscriber' CHECK (role IN ('subscriber', 'owner')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_configs (
  user_id           UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  gemini_api_key    TEXT,
  yt_client_id      TEXT,
  yt_client_secret  TEXT,
  yt_refresh_token  TEXT,
  github_token      TEXT,
  github_repo       TEXT,
  auto_enabled      BOOLEAN NOT NULL DEFAULT false,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  yt_channel_id     TEXT,
  yt_channel_title  TEXT,
  yt_channel_thumb  TEXT,
  yt_connected_at   TIMESTAMPTZ,
  niche             TEXT,
  content_language  TEXT NOT NULL DEFAULT 'en' CHECK (content_language IN ('ar', 'en')),
  broker_key_enc    TEXT,
  broker_key_hash   TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_configs_broker_key_hash ON user_configs (broker_key_hash) WHERE broker_key_hash IS NOT NULL;
-- Upgrading an existing database:
-- ALTER TABLE user_configs ADD COLUMN IF NOT EXISTS niche TEXT, ADD COLUMN IF NOT EXISTS content_language TEXT NOT NULL DEFAULT 'en',
--   ADD COLUMN IF NOT EXISTS broker_key_enc TEXT, ADD COLUMN IF NOT EXISTS broker_key_hash TEXT,
--   ADD COLUMN IF NOT EXISTS yt_channel_id TEXT, ADD COLUMN IF NOT EXISTS yt_channel_title TEXT,
--   ADD COLUMN IF NOT EXISTS yt_channel_thumb TEXT, ADD COLUMN IF NOT EXISTS yt_connected_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_users_role_created ON users (role, created_at DESC);


-- Sign-up requests (filled by the public sign-up page, handled by the owner dashboard)
CREATE TABLE IF NOT EXISTS signup_requests (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email      TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'activated', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_signup_requests_pending_email ON signup_requests (lower(email)) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_signup_requests_status_created ON signup_requests (status, created_at DESC);

-- ------------------------------------------------------------
-- 1) Create the OWNER account (change the email and password!)
-- ------------------------------------------------------------
INSERT INTO users (email, password_hash, role)
VALUES (lower('OWNER_EMAIL@example.com'), crypt('CHANGE_ME_OWNER_PASS', gen_salt('bf', 10)), 'owner')
ON CONFLICT (email) DO NOTHING;

-- ------------------------------------------------------------
-- 2) Create a new SUBSCRIBER after they pay (send them TEMP_PASS on WhatsApp;
--    they change it from the dashboard "Change Password" button)
-- ------------------------------------------------------------
-- WITH u AS (
--   INSERT INTO users (email, password_hash, role)
--   VALUES (lower('subscriber@example.com'), crypt('TEMP_PASS', gen_salt('bf', 10)), 'subscriber')
--   RETURNING id
-- )
-- INSERT INTO user_configs (user_id) SELECT id FROM u;
