-- tmail D1 schema
-- Apply locally:  wrangler d1 execute tmail --local  --file=./schema.sql
-- Apply remotely: wrangler d1 execute tmail --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS domains (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  domain     TEXT NOT NULL UNIQUE,
  enabled    INTEGER NOT NULL DEFAULT 1,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id            TEXT PRIMARY KEY,
  address       TEXT NOT NULL,
  envelope_from TEXT NOT NULL DEFAULT '',
  from_addr     TEXT NOT NULL DEFAULT '',
  from_name     TEXT NOT NULL DEFAULT '',
  subject       TEXT NOT NULL DEFAULT '',
  text_body     TEXT NOT NULL DEFAULT '',
  html_body     TEXT NOT NULL DEFAULT '',
  code          TEXT,
  attachments   TEXT NOT NULL DEFAULT '[]',
  size          INTEGER NOT NULL DEFAULT 0,
  received_at   INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_addr_time
  ON messages (address, received_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_messages_expires
  ON messages (expires_at);

CREATE TABLE IF NOT EXISTS assets (
  name       TEXT PRIMARY KEY,
  mime       TEXT NOT NULL,
  data       BLOB NOT NULL,
  size       INTEGER NOT NULL,
  etag       TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key      TEXT PRIMARY KEY,
  count    INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_reset
  ON rate_limits (reset_at);
