import { createGameHttpServer, type AuthenticateGameRequest } from "./http-api.js";
import { startPostgresGameRuntime, type PostgresRuntimeOptions } from "./postgres-runtime.js";

export type GameServerRuntimeOptions = Omit<PostgresRuntimeOptions, "onPoolError"> & Readonly<{
  authenticate: AuthenticateGameRequest;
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

  const postgres = await startPostgresGameRuntime({
    connectionString: options.connectionString,
    migrations: options.migrations,
    ...(options.maxConnections === undefined ? {} : { maxConnections: options.maxConnections }),
    onPoolError: options.onPoolError,
  });
  const server = createGameHttpServer({
    application: postgres.application,
    authenticate: options.authenticate,
    healthCheck: postgres.health,
    ...(options.logger === undefined ? {} : { logger: options.logger }),
  });

  try {
    const address = await server.listen({ host, port: options.port });
    let closePromise: Promise<void> | undefined;
    return Object.freeze({
      address,
      async health(): Promise<boolean> {
        try {
          return await postgres.health();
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
