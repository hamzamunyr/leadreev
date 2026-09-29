-- Workspace-level definitions of the custom fields every lead can hold (values live in contacts.custom_fields).
CREATE TABLE contact_fields (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'text', -- text | number | dropdown
  options TEXT,                      -- JSON array, dropdown only
  position INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_contact_fields_org_name ON contact_fields(organization_id, name COLLATE NOCASE);

-- Every existing workspace starts with the fields most sales teams need.
INSERT INTO contact_fields (id, organization_id, name, type, options, position, created_at) SELECT lower(hex(randomblob(16))), id, 'Company', 'text', NULL, 0, CAST(strftime('%s', 'now') AS INTEGER) * 1000 FROM organizations;
INSERT INTO contact_fields (id, organization_id, name, type, options, position, created_at) SELECT lower(hex(randomblob(16))), id, 'Job title', 'text', NULL, 1, CAST(strftime('%s', 'now') AS INTEGER) * 1000 FROM organizations;
INSERT INTO contact_fields (id, organization_id, name, type, options, position, created_at) SELECT lower(hex(randomblob(16))), id, 'Website', 'text', NULL, 2, CAST(strftime('%s', 'now') AS INTEGER) * 1000 FROM organizations;
INSERT INTO contact_fields (id, organization_id, name, type, options, position, created_at) SELECT lower(hex(randomblob(16))), id, 'Industry', 'text', NULL, 3, CAST(strftime('%s', 'now') AS INTEGER) * 1000 FROM organizations;
INSERT INTO contact_fields (id, organization_id, name, type, options, position, created_at) SELECT lower(hex(randomblob(16))), id, 'Location', 'text', NULL, 4, CAST(strftime('%s', 'now') AS INTEGER) * 1000 FROM organizations;
INSERT INTO contact_fields (id, organization_id, name, type, options, position, created_at) SELECT lower(hex(randomblob(16))), id, 'Deal value', 'number', NULL, 5, CAST(strftime('%s', 'now') AS INTEGER) * 1000 FROM organizations;
