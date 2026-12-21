import { readFileSync } from "node:fs";
import { createGameHttpServer, type AuthenticateGameRequest, type GameAuthHttpHandler } from "./http-api.js";
import { startPostgresGameRuntime, type PostgresRuntimeOptions } from "./postgres-runtime.js";

export type GameServerRuntimeOptions = Omit<PostgresRuntimeOptions, "onPoolError"> & Readonly<{
  authenticate: AuthenticateGameRequest;
  authHandler?: GameAuthHttpHandler;
  isTrustedOrigin?: (origin: string) => Promise<boolean> | boolean;
  additionalHealthCheck?: () => Promise<boolean>;
  host?: string;
  port: number;
  logger?: boolean;
  onPoolError: (error: Error) => void;
}>;

export async function startGameServerRuntime(options: GameServerRuntimeOptions) {
  const host = options.host ?? "127.0.0.1";
  if (!host.trim() || !Number.isSafeInteger(options.port) || options.port < 0 || options.port > 65_535) {
    throw new Error("INVALID_HTTP_RUNTIME_OPTIONS");
  }

  const characterMigration = readFileSync(new URL("../../../../packages/world-domain/migrations/0002_account_characters.sql", import.meta.url), "utf8");
  const migrations = options.migrations.some((migration) => migration.id === "0002_account_characters")
    ? options.migrations
    : [...options.migrations, { id: "0002_account_characters", sql: characterMigration }];
  const postgres = await startPostgresGameRuntime({
    connectionString: options.connectionString,
    migrations,
    ...(options.maxConnections === undefined ? {} : { maxConnections: options.maxConnections }),
    onPoolError: options.onPoolError,
  });
  const healthCheck = async (): Promise<boolean> => {
    if (!(await postgres.health())) return false;
    if (options.additionalHealthCheck && !(await options.additionalHealthCheck())) return false;
    return true;
  };
  const server = createGameHttpServer({
    application: postgres.application,
    characters: postgres.characters,
    authenticate: options.authenticate,
    healthCheck,
    ...(options.authHandler === undefined ? {} : { authHandler: options.authHandler }),
    ...(options.isTrustedOrigin === undefined ? {} : { isTrustedOrigin: options.isTrustedOrigin }),
    ...(options.logger === undefined ? {} : { logger: options.logger }),
  });

  try {
    const address = await server.listen({ host, port: options.port });
    let closePromise: Promise<void> | undefined;
    return Object.freeze({
      address,
      resolvePlayerId(accountId: string): Promise<string | undefined> {
        return postgres.characters.resolvePlayerId(accountId);
      },
      async health(): Promise<boolean> {
        try {
          return await healthCheck();
        } catch {
          return false;
        }
      },
      close(): Promise<void> {
        closePromise ??= (async () => {
          try {
            await server.close();
          } finally {
            await postgres.close();
          }
        })();
        return closePromise;
      },
    });
  } catch (error) {
    try {
      await server.close();
    } catch {
      // The listener may not have started; the database pool must still close.
    }
    await postgres.close();
    throw error;
  }
}
