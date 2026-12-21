import { Pool } from "pg";
import { createGameApplication } from "./game-application.js";
import { applyMigrations, type SqlMigration } from "../../../packages/world-domain/src/migrations.js";
import { PostgresWorldRepository } from "../../../packages/world-domain/src/postgres-world-repository.js";
import { PostgresCharacterRepository } from "../../../packages/world-domain/src/postgres-character-repository.js";

export type PostgresRuntimeOptions = Readonly<{
  connectionString: string;
  migrations: readonly SqlMigration[];
  maxConnections?: number;
  onPoolError: (error: Error) => void;
}>;

export async function startPostgresGameRuntime(options: PostgresRuntimeOptions) {
  const max = options.maxConnections ?? 10;
  if (!options.connectionString.trim() || !Number.isSafeInteger(max) || max < 1 || max > 100 ||
      typeof options.onPoolError !== "function") {
    throw new Error("INVALID_POSTGRES_RUNTIME_OPTIONS");
  }

  const pool = new Pool({
    connectionString: options.connectionString,
    max,
    application_name: "idle-v2-game-runtime",
  });
  pool.on("error", options.onPoolError);

  try {
    await pool.query("SELECT 1");
    await applyMigrations(pool, options.migrations);
    const repository = new PostgresWorldRepository(pool);
    const application = createGameApplication({ repository });
    const characters = new PostgresCharacterRepository(pool);
    let closePromise: Promise<void> | undefined;

    return Object.freeze({
      application,
      characters,
      async health(): Promise<boolean> {
        await pool.query("SELECT 1");
        return true;
      },
      close(): Promise<void> {
        closePromise ??= pool.end();
        return closePromise;
      },
    });
  } catch (error) {
    await pool.end();
    throw error;
  }
}
