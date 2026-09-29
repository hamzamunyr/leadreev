CREATE TABLE automations (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft', -- draft | active | stopped
  trigger_type TEXT NOT NULL, -- form_submitted | lead_stage_changed | tag_added | booking_created | booking_cancelled | booking_completed | webhook_received
  conditions TEXT NOT NULL DEFAULT '[]', -- JSON [{field, operator, value}]
  actions TEXT NOT NULL DEFAULT '[]', -- JSON [{type, params}]
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_automations_org_trigger ON automations(organization_id, trigger_type);

CREATE TABLE automation_runs (
  id TEXT PRIMARY KEY,
  automation_id TEXT NOT NULL REFERENCES automations(id),
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  status TEXT NOT NULL, -- success | failed
  reason TEXT,
  event_data TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_automation_runs_automation ON automation_runs(automation_id);

CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  contact_id TEXT REFERENCES contacts(id),
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_tasks_org ON tasks(organization_id);
