-- Record of payment links sent to clients from the admin "Payment requests" tab. Paddle is the
-- real source of truth for whether something was actually paid (the app's own webhook handles
-- that, in api/src/routes/billing.ts) -- this table is just the admin's send log, plus a manual
-- "mark as paid" for bookkeeping until a Paddle webhook is wired to this worker too.
CREATE TABLE payment_requests (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  organization_name TEXT NOT NULL,
  email TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  status TEXT NOT NULL DEFAULT 'sent', -- sent | paid | failed
  checkout_url TEXT,
  paddle_transaction_id TEXT,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);
CREATE INDEX idx_payment_requests_org ON payment_requests (organization_id);
CREATE INDEX idx_payment_requests_created ON payment_requests (created_at);
