-- Important things the owner should hear about (new bookings, new leads, plan limits). Not an activity log.
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  type TEXT NOT NULL,            -- booking | lead | limit
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,                     -- in-app path to open
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE INDEX idx_notifications_org ON notifications(organization_id, created_at DESC);
