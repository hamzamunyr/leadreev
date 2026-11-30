ALTER TABLE google_oauth_states
ADD COLUMN return_origin TEXT NOT NULL DEFAULT 'https://app.leadreev.com';
