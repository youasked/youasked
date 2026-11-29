-- Reply emails: who on the team wrote a reply (their first name leads the email), and a link that opens the app.
ALTER TABLE comments ADD COLUMN author_name TEXT;
ALTER TABLE apps ADD COLUMN app_url TEXT;
