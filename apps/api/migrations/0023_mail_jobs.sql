-- Emails still to be sent about a request. A run sends what it can; the 10-minute tick carries on with the rest
-- (more people than one run can reach, the day's limit, or our email provider was down). See mail.ts.
CREATE TABLE mail_jobs (
  request_id TEXT NOT NULL,
  kind TEXT NOT NULL, -- 'shipped' or 'reply:<comment id>', as in email_log
  created_at INTEGER NOT NULL,
  next_at INTEGER NOT NULL,
  PRIMARY KEY (request_id, kind)
);
CREATE INDEX mail_jobs_next ON mail_jobs (next_at);
