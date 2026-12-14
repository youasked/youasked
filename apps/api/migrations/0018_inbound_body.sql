-- A filtered inbound email keeps its text (up to 4000 characters), so the team can read it and bring it back.
ALTER TABLE inbound_emails ADD COLUMN body TEXT;

-- Replies to email conversations can go out from the app's own address (hello@theirapp.com) once its domain
-- is verified: SES DKIM records, plus a TXT record at _youasked.<domain> with this app's proof, so one app
-- can never send as a domain another app (or nobody on YouAsked) proved.
ALTER TABLE apps ADD COLUMN email_from TEXT;
ALTER TABLE apps ADD COLUMN email_from_verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE apps ADD COLUMN email_from_proof TEXT;
CREATE TABLE sender_domains (
  domain TEXT PRIMARY KEY,
  app_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
