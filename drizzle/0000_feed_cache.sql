CREATE TABLE IF NOT EXISTS feeds (
  source_id TEXT PRIMARY KEY,
  attempted_at INTEGER NOT NULL DEFAULT 0,
  checked_at INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL DEFAULT '[]',
  state TEXT NOT NULL DEFAULT 'pending'
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS refresh_lock (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  expires_at INTEGER NOT NULL
);
