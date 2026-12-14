CREATE TABLE IF NOT EXISTS qpay_receipt_email (
 code TEXT PRIMARY KEY,
 cipher TEXT,
 state TEXT NOT NULL DEFAULT 'waiting',
 due INTEGER NOT NULL,
 purge_at INTEGER NOT NULL,
 ddtd TEXT,
 email_request_id TEXT
);
CREATE INDEX IF NOT EXISTS qpay_receipt_email_due ON qpay_receipt_email(state,due,code);
CREATE INDEX IF NOT EXISTS qpay_receipt_email_purge ON qpay_receipt_email(purge_at) WHERE cipher IS NOT NULL;
