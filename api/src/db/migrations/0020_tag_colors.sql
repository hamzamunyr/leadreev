-- Every tag gets its own colour from a fixed palette; give existing tags (all "gray") distinct ones.
UPDATE tags SET color = CASE (
  SELECT COUNT(*) FROM tags t2
  WHERE t2.organization_id = tags.organization_id
    AND (t2.created_at < tags.created_at OR (t2.created_at = tags.created_at AND t2.id < tags.id))
) % 12
  WHEN 0 THEN '#fb923c' WHEN 1 THEN '#8b5cf6' WHEN 2 THEN '#34d399' WHEN 3 THEN '#ec4899'
  WHEN 4 THEN '#3b82f6' WHEN 5 THEN '#f43f5e' WHEN 6 THEN '#eab308' WHEN 7 THEN '#14b8a6'
  WHEN 8 THEN '#84cc16' WHEN 9 THEN '#06b6d4' WHEN 10 THEN '#6366f1' ELSE '#78716c'
END;
