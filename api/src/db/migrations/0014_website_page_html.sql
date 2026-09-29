-- The AI website builder now writes real, self-contained HTML/CSS instead of picking from a
-- fixed set of block templates (see services/websites.ts). Pages built this way store their
-- document here; `blocks` stays populated (and still renders) on pages built before this change.
ALTER TABLE website_pages ADD COLUMN html TEXT;
