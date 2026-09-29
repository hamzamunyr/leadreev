-- The forms table has existed since 0003 but was never wired to routes or UI. Bring it up to
-- what the forms list and builder actually need: a draft/published lifecycle, an edited
-- timestamp, and somewhere to keep submissions.

ALTER TABLE forms ADD COLUMN status TEXT NOT NULL DEFAULT 'draft'; -- draft | published
ALTER TABLE forms ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE forms ADD COLUMN title TEXT;       -- heading shown above the form
ALTER TABLE forms ADD COLUMN subtitle TEXT;

UPDATE forms SET updated_at = created_at WHERE updated_at = 0;

CREATE TABLE form_responses (
  id TEXT PRIMARY KEY,
  form_id TEXT NOT NULL REFERENCES forms(id),
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  contact_id TEXT REFERENCES contacts(id), -- set when the submission produced a CRM lead
  answers TEXT NOT NULL DEFAULT '{}',      -- JSON: { fieldId: value }
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_form_responses_form ON form_responses(form_id, created_at DESC);
CREATE INDEX idx_form_responses_org ON form_responses(organization_id);
