-- Real fields for the public booking page's host panel (see app/book/[eventTypeId]/page.tsx) —
-- previously the page had no way to show what kind of meeting it is or describe it.
ALTER TABLE event_types ADD COLUMN description TEXT;
ALTER TABLE event_types ADD COLUMN location_type TEXT NOT NULL DEFAULT 'video'; -- video | phone | in_person
