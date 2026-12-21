import { createHash } from "node:crypto";
import type { Pool } from "pg";

export type SqlMigration = Readonly<{
  id: string;
  sql: string;
}>;

const MIGRATION_LOCK_KEY = (0x49444c455632n).toString();

function checksum(sql: string): string {
  return createHash("sha256").update(sql, "utf8").digest("hex");
}

function validateMigrations(migrations: readonly SqlMigration[]): void {
  const ids = new Set<string>();
  for (const migration of migrations) {
    if (!/^[a-z0-9][a-z0-9_-]{0,119}$/.test(migration.id) ||
        !migration.sql.trim() || ids.has(migration.id)) {
      throw new Error("INVALID_MIGRATION_SET");
    }
    ids.add(migration.id);
  }
}

/**
 * Applies ordered SQL migrations under a PostgreSQL session advisory lock.
 * Every migration and its ledger row commit atomically on the same client.
 * Migration SQL must not manage its own transaction boundaries.
 */
export async function applyMigrations(
  pool: Pool,
  migrations: readonly SqlMigration[],
): Promise<readonly string[]> {
  validateMigrations(migrations);
  const client = await pool.connect();
  let lockHeld = false;
  let transactionOpen = false;
  let destroyClient = false;
  const applied: string[] = [];

  try {
    await client.query("SELECT pg_advisory_lock($1::bigint)", [MIGRATION_LOCK_KEY]);
    lockHeld = true;
    await client.query(`
      CREATE TABLE IF NOT EXISTS idle_schema_migrations (
        migration_id TEXT PRIMARY KEY,
        checksum TEXT NOT NULL CHECK (length(checksum) = 64),
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    for (const migration of migrations) {
      const digest = checksum(migration.sql);
      const existing = await client.query(
        "SELECT checksum FROM idle_schema_migrations WHERE migration_id = $1",
        [migration.id],
      );
      if (existing.rows[0]) {
        if (existing.rows[0].checksum !== digest) {
          throw new Error(`MIGRATION_CHECKSUM_MISMATCH:${migration.id}`);
        }
        continue;
      }

      await client.query("BEGIN");
      transactionOpen = true;
      await client.query(migration.sql);
      await client.query(
        "INSERT INTO idle_schema_migrations (migration_id, checksum) VALUES ($1, $2)",
        [migration.id, digest],
      );
      await client.query("COMMIT");
      transactionOpen = false;
      applied.push(migration.id);
    }

    return Object.freeze(applied);
  } catch (error) {
    if (transactionOpen) {
      try {
        await client.query("ROLLBACK");
      } catch {
        destroyClient = true;
      }
    }
    throw error;
  } finally {
    if (lockHeld && !destroyClient) {
      try {
        await client.query("SELECT pg_advisory_unlock($1::bigint)", [MIGRATION_LOCK_KEY]);
      } catch {
        destroyClient = true;
      }
    }
    client.release(destroyClient);
  }
}
