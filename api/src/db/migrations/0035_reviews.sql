ALTER TABLE organizations ADD COLUMN google_review_url TEXT;

CREATE TABLE review_requests (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  contact_id TEXT REFERENCES contacts(id),
  token TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL, -- sms | email
  status TEXT NOT NULL DEFAULT 'sent', -- sent | rated
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_review_requests_org ON review_requests(organization_id);
CREATE INDEX idx_review_requests_token ON review_requests(token);

CREATE TABLE reviews (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  review_request_id TEXT REFERENCES review_requests(id),
  contact_id TEXT REFERENCES contacts(id),
  rating INTEGER NOT NULL, -- 1-5
  feedback TEXT, -- only ever collected for 1-3 star ratings, see services/reviews.ts
  redirected_to_google INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_reviews_org_created ON reviews(organization_id, created_at);
CREATE INDEX idx_reviews_org_rating ON reviews(organization_id, rating);
