-- Separate table; does not replace a previous order/retention schema.
CREATE TABLE IF NOT EXISTS qpay_invoice_admission (
 order_hash TEXT PRIMARY KEY,
 window_id INTEGER NOT NULL,
 client_hash TEXT NOT NULL,
 proof_hash TEXT NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS qpay_admission_window_client ON qpay_invoice_admission(window_id,client_hash);
