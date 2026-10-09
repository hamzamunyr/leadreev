-- Custom line-item description for a payment request (e.g. "Social media management"
-- instead of the default "Lead Reev System") -- shown on the invoice email and sent to Paddle.
ALTER TABLE payment_requests ADD COLUMN description TEXT;
