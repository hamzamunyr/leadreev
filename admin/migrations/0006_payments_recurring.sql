-- Whether a sent payment request was for the recurring monthly price or a one-time charge.
ALTER TABLE payment_requests ADD COLUMN recurring INTEGER NOT NULL DEFAULT 1;
