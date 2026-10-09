-- Lead Reev's own CRM (same shape as the app's CRM, kept separate from customer data).
CREATE TABLE crm_stages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  position INTEGER NOT NULL
);
CREATE TABLE crm_tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'gray'
);
CREATE TABLE crm_contacts (
  id TEXT PRIMARY KEY,
  stage_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  source TEXT,
  custom_fields TEXT NOT NULL DEFAULT '{}',
  local_lead_id TEXT UNIQUE, -- set when the contact came from the free-site form
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_crm_contacts_stage ON crm_contacts (stage_id);
CREATE INDEX idx_crm_contacts_created ON crm_contacts (created_at);
CREATE TABLE crm_contact_tags (
  contact_id TEXT NOT NULL,
  tag_id TEXT NOT NULL,
  PRIMARY KEY (contact_id, tag_id)
);
CREATE TABLE crm_notes (
  id TEXT PRIMARY KEY,
  contact_id TEXT NOT NULL,
  body TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_crm_notes_contact ON crm_notes (contact_id);
CREATE TABLE crm_activity (
  id TEXT PRIMARY KEY,
  contact_id TEXT NOT NULL,
  type TEXT NOT NULL, -- created | stage_changed | tag_added | tag_removed | note_added
  data TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_crm_activity_contact ON crm_activity (contact_id);

INSERT INTO crm_stages (id, name, position) VALUES
  ('stage-new', 'New', 0), ('stage-contacted', 'Contacted', 1), ('stage-booked', 'Booked', 2), ('stage-won', 'Won', 3), ('stage-lost', 'Lost', 4);
INSERT INTO crm_tags (id, name, color) VALUES ('tag-free-site', 'Free site lead', 'green');
