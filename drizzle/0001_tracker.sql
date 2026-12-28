CREATE TABLE IF NOT EXISTS tracker_accounts (
  owner TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL DEFAULT '[]'
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS tracker_sessions (
  session_hash TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES tracker_accounts(owner) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tracker_session_expiration ON tracker_sessions(expires_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tracker_session_owner ON tracker_sessions(owner);
