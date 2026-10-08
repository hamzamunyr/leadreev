-- Leads from the leadreev.com/local "done for you" landing page. Separate from CRM contacts on
-- purpose: these are Leadreev's own sales leads, not a customer organization's data.
CREATE TABLE local_leads (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  business_name TEXT NOT NULL,
  trade TEXT NOT NULL,
  city TEXT NOT NULL,
  phone TEXT NOT NULL,
  source TEXT,
  ip TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_local_leads_created ON local_leads (created_at);
CREATE INDEX idx_local_leads_ip ON local_leads (ip, created_at);
