import type { IncomingHttpHeaders } from "node:http";
import { fromNodeHeaders } from "better-auth/node";
import type { AuthenticateGameRequest } from "./http-api.js";

type BetterAuthSessionReader = Readonly<{
  api: Readonly<{
    getSession: (input: Readonly<{ headers: Headers }>) => Promise<
      Readonly<{ user: Readonly<{ id: string }> }> | null | undefined
    >;
  }>;
}>;

export function createBetterAuthAuthenticator(options: {
  auth: BetterAuthSessionReader;
  resolvePlayerId: (accountId: string) => Promise<string | undefined>;
}): AuthenticateGameRequest {
  return async (requestHeaders: IncomingHttpHeaders) => {
    const session = await options.auth.api.getSession({
      headers: fromNodeHeaders(requestHeaders),
    });
    const accountId = session?.user.id;
    if (!accountId) return undefined;

    const playerId = await options.resolvePlayerId(accountId);
    if (typeof playerId !== "string") return undefined;
    const normalizedPlayerId = playerId.trim();
    if (!normalizedPlayerId || normalizedPlayerId.length > 128) return undefined;

    return Object.freeze({ playerId: normalizedPlayerId });
  };
}
