-- Lets staff manually set/correct a client's "next payment" date shown in the Active Clients
-- drawer -- independent of subscriptions.current_period_end (MAIN_DB, written by Paddle webhooks)
-- so a manual edit here can't be silently clobbered by the next webhook delivery, and also covers
-- clients with no live Paddle subscription at all. When set, it takes precedence over the live
-- Paddle value for display.
CREATE TABLE next_payment_overrides (
  organization_id TEXT PRIMARY KEY,
  next_payment_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
