CREATE TABLE IF NOT EXISTS shipsite_users(
  sub TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  picture TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shipsite_sessions(
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT NOT NULL,
  user_email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS by_session_user ON shipsite_sessions(user_sub);
CREATE TABLE IF NOT EXISTS shipsite_oauth_states(
  id TEXT PRIMARY KEY,
  return_to TEXT,
  verifier TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shipsite_orders(
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  email TEXT NOT NULL,
  plan TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  period TEXT NOT NULL DEFAULT 'one-time',
  mode TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'waffo',
  store_id TEXT,
  project_id TEXT,
  product_id TEXT,
  provider_checkout_id TEXT,
  provider_order_id TEXT,
  status TEXT NOT NULL,
  events TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  paid_at TEXT,
  granted_at TEXT
);
CREATE INDEX IF NOT EXISTS by_order_user ON shipsite_orders(user_sub, created_at);
CREATE INDEX IF NOT EXISTS by_order_provider ON shipsite_orders(provider_order_id);
CREATE TABLE IF NOT EXISTS shipsite_entitlements(
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  plan TEXT NOT NULL,
  order_id TEXT NOT NULL UNIQUE,
  mode TEXT NOT NULL,
  store_id TEXT,
  uses_total INTEGER NOT NULL DEFAULT 0,
  uses_left INTEGER NOT NULL DEFAULT 0,
  granted_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS by_entitlement_user ON shipsite_entitlements(user_sub);
CREATE TABLE IF NOT EXISTS shipsite_usage(
  id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  entitlement_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  detail TEXT,
  used_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS by_usage_user ON shipsite_usage(user_sub);
