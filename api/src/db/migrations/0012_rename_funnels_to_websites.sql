-- Product rename: "funnel" is now "website" throughout. Uses ALTER TABLE ... RENAME so every
-- existing row is preserved — this is a rename, not a rebuild. SQLite rewrites the REFERENCES
-- clauses in dependent tables automatically, so foreign keys survive the table renames.

ALTER TABLE funnels RENAME TO websites;
ALTER TABLE funnel_pages RENAME TO website_pages;
ALTER TABLE funnel_page_views RENAME TO website_page_views;

ALTER TABLE website_pages RENAME COLUMN funnel_id TO website_id;
ALTER TABLE website_page_views RENAME COLUMN funnel_page_id TO website_page_id;
ALTER TABLE forms RENAME COLUMN funnel_page_id TO website_page_id;

-- Index names are cosmetic, but leaving them as idx_funnel_* would make the schema confusing to
-- read later. Recreate them under the new names.
DROP INDEX idx_funnels_org;
CREATE INDEX idx_websites_org ON websites(organization_id);

DROP INDEX idx_funnel_pages_funnel;
CREATE INDEX idx_website_pages_website ON website_pages(website_id);

DROP INDEX idx_funnel_pages_slug;
CREATE UNIQUE INDEX idx_website_pages_slug ON website_pages(slug, variant);

DROP INDEX idx_funnel_page_views_page;
CREATE INDEX idx_website_page_views_page ON website_page_views(website_page_id);

-- templates.kind stores a literal 'funnel' string that the app filters on.
UPDATE templates SET kind = 'website' WHERE kind = 'funnel';
