-- Multiple line items per payment request (e.g. "Lead Reev System" monthly + a one-time
-- "Setup fee"), each with its own description, amount, and recurring/one-time choice.
-- JSON array of {description, amountCents, recurring}. amount_cents/recurring/description stay
-- as the aggregate (sum, any-recurring, joined names) for existing sort/filter/display code and
-- for rows written before this column existed.
ALTER TABLE payment_requests ADD COLUMN items TEXT;
