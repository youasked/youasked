-- Lifetime licences: a one-time payment that keeps a workspace on Solo or Pro without a subscription.
-- Kept apart from the subscription columns so a later subscription (or its cancellation) never touches it.
ALTER TABLE workspaces ADD COLUMN lifetime_plan TEXT;
ALTER TABLE workspaces ADD COLUMN lifetime_payment TEXT;
ALTER TABLE workspaces ADD COLUMN lifetime_at INTEGER;
