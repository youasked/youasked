-- Where a new account came from: the first ?ref= code it landed with on youasked.dev (cookie ya_ref,
-- e.g. "badge-acme", "board-acme", "hn"), and its own answer to "How did you hear about YouAsked?".
ALTER TABLE accounts ADD COLUMN ref TEXT;
ALTER TABLE accounts ADD COLUMN heard_from TEXT;
