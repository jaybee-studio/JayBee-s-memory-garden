CREATE TABLE IF NOT EXISTS garden_assets (code TEXT PRIMARY KEY REFERENCES garden_orders(code), share_hash TEXT NOT NULL UNIQUE, state TEXT NOT NULL CHECK(state IN ('uploading','ready','delivered','deleted')), updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS garden_expiry_idx ON garden_orders(status,expires_at);
CREATE INDEX IF NOT EXISTS garden_asset_state_idx ON garden_assets(state,updated_at);
