ALTER TABLE event_types ADD COLUMN add_to_calendar INTEGER NOT NULL DEFAULT 1; -- push bookings to the host's connected calendar
