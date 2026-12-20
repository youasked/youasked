CREATE TABLE pending_checkouts (
  workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  attempt TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL,
  interval TEXT NOT NULL,
  form TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  session_id TEXT
);
