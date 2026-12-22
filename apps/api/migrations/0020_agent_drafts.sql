-- The developer's own coding agent reads a new message, looks at the code and leaves a draft for the team to check.
-- One row per message (request + the time of the message it answers), so no message is ever picked up twice.
--   working    an agent has it (claimed_at is the lease)
--   ready      waiting for the team
--   sent       the team sent it (comment_id is the reply)
--   dismissed  the team said not now
--   failed     the agent gave up; picked up once more, then left alone
CREATE TABLE drafts (
  id TEXT PRIMARY KEY,
  app_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  seen_at INTEGER NOT NULL,
  state TEXT NOT NULL,
  agent TEXT NOT NULL,
  kind TEXT,
  cause TEXT,
  files TEXT,
  body TEXT,
  attempts INTEGER NOT NULL DEFAULT 1,
  comment_id TEXT,
  claimed_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX drafts_message ON drafts (request_id, seen_at);
CREATE INDEX drafts_app_state ON drafts (app_id, state, updated_at DESC);

-- A commit on the main branch named a request without saying "closes", so nobody was told. Ask the team if it's live.
CREATE TABLE live_checks (
  request_id TEXT PRIMARY KEY,
  app_id TEXT NOT NULL,
  sha TEXT NOT NULL,
  note TEXT,
  state TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX live_checks_app ON live_checks (app_id, state);

-- When `npx youasked watch` last checked in, and which agent it runs.
ALTER TABLE apps ADD COLUMN agent_seen_at INTEGER;
ALTER TABLE apps ADD COLUMN agent_name TEXT;

-- "Did it work?" One answer per person per request, asked once a fix they reported is live.
CREATE TABLE outcomes (
  request_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  app_id TEXT NOT NULL,
  answer TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (request_id, user_id)
);
CREATE INDEX outcomes_app ON outcomes (app_id, created_at);

-- When the person last said a fix didn't work, so the team and the agent see that this isn't a first message.
-- stuck_fix_at is when they'd been told that fix was live, and stuck_fix_note is what they were told: what was already tried.
ALTER TABLE requests ADD COLUMN stuck_at INTEGER;
ALTER TABLE requests ADD COLUMN stuck_fix_at INTEGER;
ALTER TABLE requests ADD COLUMN stuck_fix_note TEXT;

-- Something was broken, rather than something they wanted. When the fix is live, they're asked if it works.
ALTER TABLE requests ADD COLUMN bug INTEGER NOT NULL DEFAULT 0;

-- One-time codes that connect a project folder from the terminal (npx youasked watch). Gone after one use or two minutes.
CREATE TABLE cli_grants (
  code_hash TEXT PRIMARY KEY,
  app_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  challenge TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

-- The owner's own cloud agent, started when someone writes in (wake.ts). One per app; the token is encrypted.
CREATE TABLE wakes (
  app_id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  token_enc TEXT NOT NULL,
  due INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER NOT NULL DEFAULT 0,
  day TEXT,
  today INTEGER NOT NULL DEFAULT 0,
  broken INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  woke_at INTEGER,
  session_url TEXT,
  created_at INTEGER NOT NULL
);
