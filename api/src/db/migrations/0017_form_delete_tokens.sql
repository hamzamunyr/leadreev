CREATE TABLE form_delete_tokens (
  token_hash TEXT PRIMARY KEY,
  form_id TEXT NOT NULL REFERENCES forms(id),
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_form_delete_tokens_form ON form_delete_tokens(form_id);
CREATE INDEX idx_form_delete_tokens_expiry ON form_delete_tokens(expires_at);