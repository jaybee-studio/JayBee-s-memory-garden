CREATE TABLE IF NOT EXISTS qpay_orders (
 token_hash TEXT PRIMARY KEY,
 code TEXT NOT NULL UNIQUE,
 share_hash TEXT NOT NULL UNIQUE,
 amount INTEGER NOT NULL,
 tier INTEGER NOT NULL,
 created INTEGER NOT NULL,
 invoice TEXT UNIQUE,
 expires INTEGER,
 paid INTEGER,
 qr TEXT,
 urls TEXT,
 recovery_cipher TEXT,
 consent_version TEXT,
 storage_released_at INTEGER,
 payload_hash TEXT,
 ready INTEGER NOT NULL DEFAULT 0,
 tg_state INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS qpay_capacity_held ON qpay_orders(token_hash) WHERE storage_released_at IS NULL;
