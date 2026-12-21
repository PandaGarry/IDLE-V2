import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";

export type CharacterSummary = Readonly<{ id: string; slotIndex: number; displayName: string; createdAt: Date }>;
export type CharacterSlot = Readonly<{ index: number; status: "occupied" | "available" | "locked"; character: CharacterSummary | undefined }>;
export type CreateCharacterResult = Readonly<{ character: CharacterSummary; created: boolean }>;
const SLOT_COUNT = 3;

function normalizeAccountId(accountId: string): string {
  const normalized = accountId.trim();
  if (!normalized || normalized.length > 128) throw new Error("INVALID_ACCOUNT_ID");
  return normalized;
}

function normalizeCharacterName(displayName: string): string {
  const normalized = displayName.trim();
  if (!normalized || normalized.length > 32 || /[\u0000-\u001f\u007f]/u.test(normalized)) throw new Error("INVALID_CHARACTER_NAME");
  return normalized;
}

type CharacterRow = { id: string; slot_index: number; display_name: string; created_at: Date };
function toCharacter(row: CharacterRow): CharacterSummary {
  return Object.freeze({ id: row.id, slotIndex: Number(row.slot_index), displayName: row.display_name, createdAt: new Date(row.created_at) });
}

async function ensureGameAccount(client: Pool | PoolClient, accountId: string): Promise<void> {
  await client.query("INSERT INTO game_account (account_id) VALUES ($1) ON CONFLICT (account_id) DO NOTHING", [accountId]);
}

/** PostgreSQL ownership boundary. The account row lock serializes creation; the DB trigger independently enforces the current per-account limit. */
export class PostgresCharacterRepository {
  constructor(private readonly pool: Pool) {}

  async listSlots(accountIdInput: string): Promise<readonly CharacterSlot[]> {
    const accountId = normalizeAccountId(accountIdInput);
    await ensureGameAccount(this.pool, accountId);
    const [account, characters] = await Promise.all([
      this.pool.query<{ character_limit: number }>("SELECT character_limit FROM game_account WHERE account_id = $1", [accountId]),
      this.pool.query<CharacterRow>("SELECT id, slot_index, display_name, created_at FROM player_character WHERE owner_account_id = $1 ORDER BY slot_index", [accountId]),
    ]);
    const limit = Number(account.rows[0]?.character_limit ?? 1);
    const bySlot = new Map(characters.rows.map((row) => [Number(row.slot_index), toCharacter(row)]));
    return Object.freeze(Array.from({ length: SLOT_COUNT }, (_, offset) => {
      const index = offset + 1;
      const character = bySlot.get(index);
      return Object.freeze({ index, status: character ? "occupied" as const : index <= limit ? "available" as const : "locked" as const, character });
    }));
  }

  async createCharacter(accountIdInput: string, displayNameInput: string): Promise<CreateCharacterResult> {
    const accountId = normalizeAccountId(accountIdInput);
    const displayName = normalizeCharacterName(displayNameInput);
    const client = await this.pool.connect();
    let transactionOpen = false;
    try {
      await client.query("BEGIN"); transactionOpen = true;
      await ensureGameAccount(client, accountId);
      const account = await client.query<{ character_limit: number }>("SELECT character_limit FROM game_account WHERE account_id = $1 FOR UPDATE", [accountId]);
      const existing = await client.query<CharacterRow>("SELECT id, slot_index, display_name, created_at FROM player_character WHERE owner_account_id = $1 ORDER BY slot_index LIMIT 1", [accountId]);
      if (existing.rows[0]) {
        await client.query("COMMIT"); transactionOpen = false;
        return Object.freeze({ character: toCharacter(existing.rows[0]), created: false });
      }
      const limit = Number(account.rows[0]?.character_limit ?? 1);
      const occupied = await client.query<{ slot_index: number }>("SELECT slot_index FROM player_character WHERE owner_account_id = $1", [accountId]);
      const occupiedSlots = new Set(occupied.rows.map((row) => Number(row.slot_index)));
      let slotIndex = 0;
      for (let candidate = 1; candidate <= limit; candidate += 1) if (!occupiedSlots.has(candidate)) { slotIndex = candidate; break; }
      if (slotIndex === 0) throw new Error("CHARACTER_LIMIT_REACHED");
      const inserted = await client.query<CharacterRow>("INSERT INTO player_character (id, owner_account_id, slot_index, display_name) VALUES ($1, $2, $3, $4) RETURNING id, slot_index, display_name, created_at", [randomUUID(), accountId, slotIndex, displayName]);
      const row = inserted.rows[0];
      if (!row) throw new Error("CHARACTER_CREATE_FAILED");
      await client.query("COMMIT"); transactionOpen = false;
      return Object.freeze({ character: toCharacter(row), created: true });
    } catch (error) {
      if (transactionOpen) await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally { client.release(); }
  }

  async resolvePlayerId(accountIdInput: string): Promise<string | undefined> {
    const accountId = normalizeAccountId(accountIdInput);
    const result = await this.pool.query<{ id: string }>("SELECT id FROM player_character WHERE owner_account_id = $1 ORDER BY slot_index LIMIT 1", [accountId]);
    return result.rows[0]?.id;
  }
}
