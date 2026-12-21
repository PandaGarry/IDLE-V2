import type { IncomingHttpHeaders } from "node:http";
import { fromNodeHeaders } from "better-auth/node";
import type { AuthenticateGameRequest, GameAuthHttpHandler } from "./http-api.js";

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
    if (typeof playerId === "string") {
      const normalizedPlayerId = playerId.trim();
      if (normalizedPlayerId && normalizedPlayerId.length <= 128) {
        return Object.freeze({ accountId, playerId: normalizedPlayerId });
      }
    }
    return Object.freeze({ accountId });
  };
}

type BetterAuthHttpHandlerSource = Readonly<{
  handler: (request: Request) => Promise<Response>;
}>;

export function createBetterAuthHttpHandler(
  auth: BetterAuthHttpHandlerSource,
  baseURL: string,
): GameAuthHttpHandler {
  return async ({ method, url, headers, body }) => {
    const requestURL = new URL(url, baseURL);
    const requestHeaders = fromNodeHeaders(headers);
    const bodyText = body === undefined
      ? undefined
      : typeof body === "string"
        ? body
        : JSON.stringify(body);
    const request = new Request(requestURL, {
      method,
      headers: requestHeaders,
      ...(bodyText === undefined ? {} : { body: bodyText }),
    });
    return auth.handler(request);
  };
}
