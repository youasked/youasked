-- A message written while only the team could read the app, on a request from when everyone could. The request goes
-- back to everyone if the maker switches back. This message never does: it stays between its writer and the team.
ALTER TABLE comments ADD COLUMN private INTEGER NOT NULL DEFAULT 0;
-- How many of a request's comments those are, so the number other people see matches what they can read.
ALTER TABLE requests ADD COLUMN private_comments INTEGER NOT NULL DEFAULT 0;

-- Apps that are private today: we can't tell which comments on their older public requests came after the switch,
-- so all of them stay private.
UPDATE comments SET private = 1 WHERE request_id IN (SELECT r.id FROM requests r JOIN apps a ON a.id = r.app_id WHERE a.private_mode = 1 AND r.private = 0);
UPDATE requests SET private_comments = (SELECT COUNT(*) FROM comments c WHERE c.request_id = requests.id AND c.private = 1)
 WHERE private = 0 AND app_id IN (SELECT id FROM apps WHERE private_mode = 1);
