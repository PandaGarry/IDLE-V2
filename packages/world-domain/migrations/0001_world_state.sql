CREATE TABLE IF NOT EXISTS world_resource_node (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('tree', 'berry-bush')),
  remaining BIGINT NOT NULL CHECK (remaining BETWEEN 0 AND 9007199254740991),
  version BIGINT NOT NULL CHECK (version BETWEEN 1 AND 9007199254740991)
);

CREATE TABLE IF NOT EXISTS player_inventory (
  player_id TEXT PRIMARY KEY CHECK (length(btrim(player_id)) > 0),
  version BIGINT NOT NULL CHECK (version BETWEEN 0 AND 9007199254740991)
);

CREATE TABLE IF NOT EXISTS player_inventory_item (
  player_id TEXT NOT NULL REFERENCES player_inventory(player_id) ON DELETE CASCADE,
  item_id TEXT NOT NULL CHECK (length(btrim(item_id)) > 0),
  quantity BIGINT NOT NULL CHECK (quantity BETWEEN 0 AND 9007199254740991),
  PRIMARY KEY (player_id, item_id)
);

CREATE TABLE IF NOT EXISTS world_idempotency_receipt (
  idempotency_key TEXT PRIMARY KEY CHECK (length(btrim(idempotency_key)) > 0),
  player_id TEXT NOT NULL CHECK (length(btrim(player_id)) > 0),
  target_id TEXT NOT NULL,
  resource_kind TEXT NOT NULL CHECK (resource_kind IN ('wood', 'berries')),
  item_id TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK (amount BETWEEN 1 AND 9007199254740991),
  committed_target_version BIGINT NOT NULL CHECK (committed_target_version BETWEEN 2 AND 9007199254740991),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS world_idempotency_receipt_player_idx
  ON world_idempotency_receipt (player_id, created_at);
