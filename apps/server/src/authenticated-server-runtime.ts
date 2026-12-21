import { readFileSync } from "node:fs";
import { startBetterAuthRuntime, type BetterAuthRuntimeOptions } from "./better-auth-runtime.js";
import { startGameServerRuntime, type GameServerRuntimeOptions } from "./server-runtime.js";

export type AuthenticatedGameServerRuntimeOptions = Omit<
  GameServerRuntimeOptions,
  "authenticate" | "authHandler" | "isTrustedOrigin" | "additionalHealthCheck"
> & Readonly<{
  betterAuth: Omit<BetterAuthRuntimeOptions, "connectionString" | "onPoolError" | "resolvePlayerId">;
}>;

export async function startAuthenticatedGameServerRuntime(
  options: AuthenticatedGameServerRuntimeOptions,
) {
  let resolvePlayerId: (accountId: string) => Promise<string | undefined> = async () => undefined;
  const auth = await startBetterAuthRuntime({
    connectionString: options.connectionString,
    ...options.betterAuth,
    resolvePlayerId: (accountId) => resolvePlayerId(accountId),
    onPoolError: options.onPoolError,
  });

  try {
    const characterMigration = readFileSync(new URL("../../../../packages/world-domain/migrations/0002_account_characters.sql", import.meta.url), "utf8");
    const migrations = options.migrations.some((migration) => migration.id === "0002_account_characters")
      ? options.migrations
      : [...options.migrations, { id: "0002_account_characters", sql: characterMigration }];
    const game = await startGameServerRuntime({
      connectionString: options.connectionString,
      migrations,
      ...(options.maxConnections === undefined ? {} : { maxConnections: options.maxConnections }),
      authenticate: auth.authenticate,
      authHandler: auth.handler,
      isTrustedOrigin: auth.isTrustedOrigin,
      additionalHealthCheck: auth.health,
      ...(options.host === undefined ? {} : { host: options.host }),
      port: options.port,
      ...(options.logger === undefined ? {} : { logger: options.logger }),
      onPoolError: options.onPoolError,
    });
    // The authenticator is invoked only after the HTTP listener starts; resolve IDs from the same durable character repository used by account routes.
    // The runtime exposes its character repository through the composed server runtime below.
    resolvePlayerId = async (accountId) => game.resolvePlayerId(accountId);

    let closePromise: Promise<void> | undefined;
    return Object.freeze({
      address: game.address,
      health: game.health,
      close(): Promise<void> {
        closePromise ??= (async () => {
          try {
            await game.close();
          } finally {
            await auth.close();
          }
        })();
        return closePromise;
      },
    });
  } catch (error) {
    await auth.close();
    throw error;
  }
}
