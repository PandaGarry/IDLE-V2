import { getMigrations } from "better-auth/db/migration";
import { betterAuth } from "better-auth";
import { Pool } from "pg";
import { createBetterAuthAuthenticator, createBetterAuthHttpHandler } from "./better-auth-adapter.js";

export type BetterAuthRuntimeOptions = Readonly<{
  connectionString: string;
  secret: string;
  baseURL: string;
  trustedOrigins: readonly string[];
  resolvePlayerId: (accountId: string) => Promise<string | undefined>;
  schemaName?: string;
  maxConnections?: number;
  useSecureCookies?: boolean;
}>;

function validateOptions(options: BetterAuthRuntimeOptions): {
  schemaName: string;
  maxConnections: number;
} {
  const schemaName = options.schemaName ?? "auth";
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(schemaName)) {
    throw new Error("INVALID_AUTH_SCHEMA_NAME");
  }
  if (!options.connectionString.trim()) throw new Error("MISSING_AUTH_DATABASE_URL");
  if (options.secret.length < 32) throw new Error("BETTER_AUTH_SECRET_TOO_SHORT");
  const baseURL = new URL(options.baseURL);
  if (baseURL.protocol !== "https:" && baseURL.hostname !== "localhost" && baseURL.hostname !== "127.0.0.1") {
    throw new Error("BETTER_AUTH_BASE_URL_MUST_USE_HTTPS");
  }
  if (options.trustedOrigins.length === 0) throw new Error("BETTER_AUTH_TRUSTED_ORIGINS_REQUIRED");
  for (const origin of options.trustedOrigins) {
    const parsed = new URL(origin);
    if (parsed.origin !== origin || (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1")) {
      throw new Error("INVALID_BETTER_AUTH_TRUSTED_ORIGIN");
    }
  }
  const maxConnections = options.maxConnections ?? 4;
  if (!Number.isSafeInteger(maxConnections) || maxConnections < 1 || maxConnections > 32) {
    throw new Error("INVALID_AUTH_POOL_SIZE");
  }
  return { schemaName, maxConnections };
}

export async function startBetterAuthRuntime(options: BetterAuthRuntimeOptions) {
  const { schemaName, maxConnections } = validateOptions(options);

  const schemaPool = new Pool({ connectionString: options.connectionString, max: 1 });
  try {
    await schemaPool.query(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`);
  } finally {
    await schemaPool.end();
  }

  const pool = new Pool({
    connectionString: options.connectionString,
    max: maxConnections,
    options: `-c search_path=${schemaName}`,
    application_name: "idle-v2-better-auth",
  });

  try {
    const auth = betterAuth({
      database: pool,
      baseURL: options.baseURL,
      secret: options.secret,
      trustedOrigins: [...options.trustedOrigins],
      emailAndPassword: {
        enabled: true,
      },
      advanced: {
        useSecureCookies: options.useSecureCookies ?? true,
      },
    });

    const migrations = await getMigrations(auth.options);
    await migrations.runMigrations();

    return Object.freeze({
      auth,
      authenticate: createBetterAuthAuthenticator({
        auth,
        resolvePlayerId: options.resolvePlayerId,
      }),
      handler: createBetterAuthHttpHandler(auth, options.baseURL),
      async isTrustedOrigin(origin: string): Promise<boolean> {
        const context = await auth.$context;
        return context.isTrustedOrigin(origin);
      },
      async health(): Promise<boolean> {
        try {
          await pool.query("SELECT 1");
          return true;
        } catch {
          return false;
        }
      },
      close: (() => {
        let closePromise: Promise<void> | undefined;
        return () => {
          closePromise ??= pool.end();
          return closePromise;
        };
      })(),
    });
  } catch (error) {
    await pool.end();
    throw error;
  }
}
