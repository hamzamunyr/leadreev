CREATE TABLE calendar_connections (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  provider TEXT NOT NULL DEFAULT 'google',
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  calendar_id TEXT NOT NULL DEFAULT 'primary',
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_calendar_connections_user ON calendar_connections(user_id);

CREATE TABLE availability (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  weekly_hours TEXT NOT NULL DEFAULT '{}', -- JSON: { "mon": [["09:00","17:00"]], ... }
  buffer_minutes INTEGER NOT NULL DEFAULT 0,
  max_bookings_per_day INTEGER,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_availability_user ON availability(user_id);

CREATE TABLE event_types (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  round_robin_user_ids TEXT NOT NULL DEFAULT '[]', -- JSON array; empty = single host
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_event_types_org_slug ON event_types(organization_id, slug);

CREATE TABLE bookings (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  event_type_id TEXT NOT NULL REFERENCES event_types(id),
  host_user_id TEXT NOT NULL REFERENCES users(id),
  contact_id TEXT REFERENCES contacts(id),
  attendee_name TEXT NOT NULL,
  attendee_email TEXT NOT NULL,
  start_at INTEGER NOT NULL,
  end_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed', -- confirmed | cancelled | completed
  recurrence_group_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_bookings_org ON bookings(organization_id);
CREATE INDEX idx_bookings_host_time ON bookings(host_user_id, start_at);

CREATE TABLE booking_waitlist (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  event_type_id TEXT NOT NULL REFERENCES event_types(id),
  requested_date TEXT NOT NULL, -- YYYY-MM-DD
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_waitlist_event_date ON booking_waitlist(event_type_id, requested_date);
