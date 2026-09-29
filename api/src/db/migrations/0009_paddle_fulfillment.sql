-- Paddle customer mirror. Keyed by Paddle's own customer_id (not organization_id) because
-- customer.* and subscription.* events can arrive out of order — a customer event may land
-- before we know which org it belongs to. organization_id is backfilled once a subscription
-- event (which carries organizationId in custom_data) links the two.
CREATE TABLE paddle_customers (
  paddle_customer_id TEXT PRIMARY KEY,
  organization_id TEXT REFERENCES organizations(id),
  email TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_paddle_customers_org ON paddle_customers(organization_id);

ALTER TABLE subscriptions ADD COLUMN paddle_customer_id TEXT;
ALTER TABLE subscriptions ADD COLUMN price_id TEXT;
ALTER TABLE subscriptions ADD COLUMN product_id TEXT;
ALTER TABLE subscriptions ADD COLUMN scheduled_change_action TEXT;
ALTER TABLE subscriptions ADD COLUMN scheduled_change_at INTEGER;
