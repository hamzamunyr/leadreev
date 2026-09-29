CREATE TABLE pipeline_stages (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_pipeline_stages_org ON pipeline_stages(organization_id);

CREATE TABLE contacts (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  pipeline_stage_id TEXT NOT NULL REFERENCES pipeline_stages(id),
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  source TEXT,
  custom_fields TEXT NOT NULL DEFAULT '{}', -- JSON
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_contacts_org ON contacts(organization_id);
CREATE INDEX idx_contacts_org_email ON contacts(organization_id, email);
CREATE INDEX idx_contacts_stage ON contacts(pipeline_stage_id);

CREATE TABLE tags (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'gray',
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_tags_org ON tags(organization_id);

CREATE TABLE contact_tags (
  contact_id TEXT NOT NULL REFERENCES contacts(id),
  tag_id TEXT NOT NULL REFERENCES tags(id),
  PRIMARY KEY (contact_id, tag_id)
);

CREATE TABLE contact_notes (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  contact_id TEXT NOT NULL REFERENCES contacts(id),
  body TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_contact_notes_contact ON contact_notes(contact_id);

CREATE TABLE contact_activity (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  contact_id TEXT NOT NULL REFERENCES contacts(id),
  type TEXT NOT NULL, -- stage_changed | tag_added | tag_removed | note_added | created | booking_created | ...
  data TEXT NOT NULL DEFAULT '{}', -- JSON
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_contact_activity_contact ON contact_activity(contact_id);
