CREATE TABLE funnels (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft', -- draft | published
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_funnels_org ON funnels(organization_id);

CREATE TABLE funnel_pages (
  id TEXT PRIMARY KEY,
  funnel_id TEXT NOT NULL REFERENCES funnels(id),
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  slug TEXT NOT NULL, -- unique per org, e.g. 'my-webinar' -> leadreev.site/my-webinar
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  blocks TEXT NOT NULL DEFAULT '[]', -- JSON array of {id, type, props}
  variant TEXT NOT NULL DEFAULT 'A', -- A | B
  seo_title TEXT,
  seo_description TEXT,
  seo_image_url TEXT,
  ad_pixel_id TEXT,
  views INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_funnel_pages_funnel ON funnel_pages(funnel_id);
CREATE UNIQUE INDEX idx_funnel_pages_org_slug ON funnel_pages(organization_id, slug, variant);

CREATE TABLE funnel_page_views (
  id TEXT PRIMARY KEY,
  funnel_page_id TEXT NOT NULL REFERENCES funnel_pages(id),
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  event TEXT NOT NULL, -- view | form_submit
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_funnel_page_views_page ON funnel_page_views(funnel_page_id);

CREATE TABLE forms (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  funnel_page_id TEXT REFERENCES funnel_pages(id),
  name TEXT NOT NULL,
  fields TEXT NOT NULL DEFAULT '[]', -- JSON array of {name, label, type}
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_forms_org ON forms(organization_id);
