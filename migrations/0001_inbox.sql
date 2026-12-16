CREATE TABLE IF NOT EXISTS shipsite_contact_messages(id TEXT PRIMARY KEY, path TEXT, payload TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS shipsite_events(id TEXT PRIMARY KEY, name TEXT, path TEXT, props TEXT, occurred_at TEXT, sid TEXT);
CREATE INDEX IF NOT EXISTS by_event_time ON shipsite_events(occurred_at);
