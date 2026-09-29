CREATE TABLE template_pages (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL REFERENCES templates(id),
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  position INTEGER NOT NULL,
  html TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_template_pages_template_id ON template_pages(template_id);
