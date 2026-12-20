-- Cloudflare D1 table for the optional server. Run: npx wrangler d1 execute dgst-library --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,          -- YYYY-MM-DD
  kind TEXT NOT NULL,         -- search (n = results; 0 = no result) | quiz | view | topic | question | ask
  video_id TEXT,
  query TEXT,                 -- search words or question (no personal data)
  n INTEGER DEFAULT 0         -- result count, quiz score, or output tokens for ask
);
CREATE INDEX IF NOT EXISTS events_kind_day ON events(kind, day);
