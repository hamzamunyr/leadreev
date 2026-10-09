-- Admin sign-in state lives in its own database, so nothing here touches the app's tables.
CREATE TABLE admin_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE admin_sessions (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  ip TEXT,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE admin_login_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT,
  ip TEXT,
  event TEXT NOT NULL, -- code_requested | code_sent | blocked_email | signed_in | bad_code | signed_out
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_admin_login_log_created ON admin_login_log (created_at);
CREATE INDEX idx_admin_login_log_ip ON admin_login_log (ip, event, created_at);
