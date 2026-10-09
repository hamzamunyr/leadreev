-- Admin passwords (PBKDF2 hash, same format as the app). Sign-in needs this password and then an email code.
CREATE TABLE admin_credentials (
  email TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
