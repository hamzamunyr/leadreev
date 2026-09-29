-- Public funnel pages are resolved by slug alone (leadreev.site/[slug]), not scoped by
-- organization_id, so slugs must be unique across all orgs, not just within one.
-- Existing per-org-only uniqueness let two orgs collide on the same slug, silently shadowing
-- one org's public page with another's. Dedupe any existing collisions (keep the oldest row,
-- rename the rest) before enforcing the real constraint.
UPDATE funnel_pages
SET slug = slug || '-' || substr(id, 1, 8)
WHERE id NOT IN (
  SELECT fp2.id FROM funnel_pages fp2
  WHERE fp2.slug = funnel_pages.slug AND fp2.variant = funnel_pages.variant
  ORDER BY fp2.created_at ASC, fp2.id ASC LIMIT 1
);

DROP INDEX idx_funnel_pages_org_slug;
CREATE UNIQUE INDEX idx_funnel_pages_slug ON funnel_pages(slug, variant);
