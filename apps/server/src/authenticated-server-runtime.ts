import { startBetterAuthRuntime, type BetterAuthRuntimeOptions } from "./better-auth-runtime.js";
import { startGameServerRuntime, type GameServerRuntimeOptions } from "./server-runtime.js";

export type AuthenticatedGameServerRuntimeOptions = Omit<
  GameServerRuntimeOptions,
  "authenticate" | "authHandler" | "isTrustedOrigin" | "additionalHealthCheck"
> & Readonly<{
  betterAuth: Omit<BetterAuthRuntimeOptions, "connectionString" | "onPoolError">;
}>;

export async function startAuthenticatedGameServerRuntime(
  options: AuthenticatedGameServerRuntimeOptions,
) {
  const auth = await startBetterAuthRuntime({
    connectionString: options.connectionString,
    ...options.betterAuth,
    onPoolError: options.onPoolError,
  });

  try {
    const game = await startGameServerRuntime({
      connectionString: options.connectionString,
      migrations: options.migrations,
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
