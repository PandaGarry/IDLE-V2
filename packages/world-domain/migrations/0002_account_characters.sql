CREATE TABLE IF NOT EXISTS game_account (
  account_id TEXT PRIMARY KEY CHECK (length(btrim(account_id)) BETWEEN 1 AND 128),
  character_limit SMALLINT NOT NULL DEFAULT 1 CHECK (character_limit BETWEEN 1 AND 3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS player_character (
  id TEXT PRIMARY KEY CHECK (length(btrim(id)) BETWEEN 1 AND 128),
  owner_account_id TEXT NOT NULL REFERENCES game_account(account_id) ON DELETE RESTRICT,
  slot_index SMALLINT NOT NULL CHECK (slot_index BETWEEN 1 AND 3),
  display_name TEXT NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 32),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT player_character_account_slot_unique UNIQUE (owner_account_id, slot_index)
);

CREATE INDEX IF NOT EXISTS player_character_owner_created_idx
  ON player_character (owner_account_id, created_at);

CREATE OR REPLACE FUNCTION enforce_player_character_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  allowed_characters SMALLINT;
  owned_characters BIGINT;
BEGIN
  SELECT character_limit INTO allowed_characters
    FROM game_account WHERE account_id = NEW.owner_account_id FOR UPDATE;
  IF allowed_characters IS NULL THEN RAISE EXCEPTION 'GAME_ACCOUNT_NOT_FOUND'; END IF;
  IF NEW.slot_index > allowed_characters THEN RAISE EXCEPTION 'CHARACTER_SLOT_LOCKED'; END IF;
  SELECT count(*) INTO owned_characters FROM player_character
    WHERE owner_account_id = NEW.owner_account_id AND id <> NEW.id;
  IF owned_characters >= allowed_characters THEN RAISE EXCEPTION 'CHARACTER_LIMIT_REACHED'; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS player_character_limit_guard ON player_character;
CREATE TRIGGER player_character_limit_guard
  BEFORE INSERT OR UPDATE OF owner_account_id, slot_index ON player_character
  FOR EACH ROW EXECUTE FUNCTION enforce_player_character_limit();
