CREATE TABLE ai_action_logs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  request TEXT NOT NULL,
  function_called TEXT,
  params TEXT,
  result TEXT,
  status TEXT NOT NULL, -- success | failed | unmapped
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_ai_logs_org ON ai_action_logs(organization_id);

CREATE TABLE templates (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL, -- funnel | automation
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  definition TEXT NOT NULL, -- JSON: funnel pages/blocks, or automation trigger/conditions/actions
  created_at INTEGER NOT NULL
);

CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) UNIQUE,
  provider TEXT NOT NULL, -- polar | paddle
  provider_subscription_id TEXT,
  plan TEXT NOT NULL DEFAULT 'free', -- free | pro | growth
  status TEXT NOT NULL DEFAULT 'active',
  current_period_end INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
