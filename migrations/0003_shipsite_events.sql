-- shipsite_events: the site's event record (browser events posted to
-- /api/_site/events and server-only funnel events). Purely additive and
-- idempotent: on a database where 0001 already created the table and its
-- time index every statement below is a no-op; on one whose applied chain
-- predates them it supplies exactly the structure the event writes need.
-- No existing table is altered, and no cleanup job or trigger is installed
-- here (the 90-day cleanup stays a separate, owner-consented change).

CREATE TABLE IF NOT EXISTS shipsite_events(
  id TEXT PRIMARY KEY,
  name TEXT,
  path TEXT,
  props TEXT,
  occurred_at TEXT,
  sid TEXT
);

CREATE INDEX IF NOT EXISTS by_event_time ON shipsite_events(occurred_at);
CREATE INDEX IF NOT EXISTS by_event_name ON shipsite_events(name);
CREATE INDEX IF NOT EXISTS by_event_sid ON shipsite_events(sid);
