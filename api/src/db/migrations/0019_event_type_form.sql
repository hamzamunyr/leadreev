ALTER TABLE event_types ADD COLUMN form_id TEXT REFERENCES forms(id); -- form guests fill in after picking a time
