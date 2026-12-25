-- When we emailed an app's owner that somebody asked for something, because nobody would have heard (owner-mail.ts).
-- Once per app.
ALTER TABLE apps ADD COLUMN owner_told_at INTEGER;
