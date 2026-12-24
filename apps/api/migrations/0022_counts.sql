-- Our own funnel, as daily totals: how many people landed, copied the prompt, opened sign-in, started a checkout,
-- and which assistants read the site. Totals only: no address, cookie id or account is ever stored here.
CREATE TABLE counts (
  day TEXT NOT NULL,   -- Singapore date
  step TEXT NOT NULL,  -- visit, page, missing, copied, signin, checkout, limit
  what TEXT NOT NULL,  -- where from, which page, which plan
  who TEXT NOT NULL,   -- person, or the assistant ("claude", "chatgpt")
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, step, what, who)
);

-- When an app was claimed in a workspace (or made in one), and when it was first used outside localhost.
ALTER TABLE apps ADD COLUMN claimed_at INTEGER;
ALTER TABLE apps ADD COLUMN live_at INTEGER;

-- What `npx youasked init` found: the kind of project, and which coding agent ran it.
ALTER TABLE signups ADD COLUMN kind TEXT;
ALTER TABLE signups ADD COLUMN agent TEXT;

-- Our own workspaces (the team's, the demo, the store reviewer's), so they never count as customers.
ALTER TABLE workspaces ADD COLUMN ours INTEGER NOT NULL DEFAULT 0;
