-- Additive; independent from payment/legacy tables and never stores QR or lottery.
CREATE TABLE IF NOT EXISTS qpay_ebarimt_receipts (
 order_code TEXT PRIMARY KEY,
 first_attempt_at INTEGER NOT NULL,
 attempted_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('claimed','retryable','held','issued')),
 attempts INTEGER NOT NULL CHECK(attempts BETWEEN 1 AND 2),
 ddtd TEXT
);
