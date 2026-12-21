import test from "node:test";
import assert from "node:assert/strict";
import type { IncomingHttpHeaders } from "node:http";
import { createBetterAuthAuthenticator } from "./better-auth-adapter.js";

test("Better Auth adapter resolves cookie-backed account sessions into server-owned player IDs", async () => {
  let observedHeaders: Headers | undefined;
  let resolvedAccountId: string | undefined;
  const authenticate = createBetterAuthAuthenticator({
    auth: {
      api: {
        getSession: async ({ headers }) => {
          observedHeaders = headers;
          return headers.get("cookie") === "better-auth.session_token=valid"
            ? { user: { id: "account-42" } }
            : null;
        },
      },
    },
    resolvePlayerId: async (accountId) => {
      resolvedAccountId = accountId;
      return "  character-42  ";
    },
  });

  const requestHeaders: IncomingHttpHeaders = {
    cookie: "better-auth.session_token=valid",
    "user-agent": "IDLE-V2 test",
  };
  const actor = await authenticate(requestHeaders);

  assert.equal(observedHeaders?.get("cookie"), "better-auth.session_token=valid");
  assert.equal(observedHeaders?.get("user-agent"), "IDLE-V2 test");
  assert.equal(resolvedAccountId, "account-42");
  assert.deepEqual(actor, { accountId: "account-42", playerId: "character-42" });
});

test("Better Auth adapter preserves authenticated accounts without a character and rejects missing sessions", async () => {
  let resolveCalls = 0;
  const authenticate = createBetterAuthAuthenticator({
    auth: {
      api: {
        getSession: async ({ headers }) =>
          headers.get("cookie") === "better-auth.session_token=valid"
            ? { user: { id: "account-42" } }
            : null,
      },
    },
    resolvePlayerId: async () => {
      resolveCalls += 1;
      return undefined;
    },
  });

  assert.equal(await authenticate({ cookie: "better-auth.session_token=missing" }), undefined);
  assert.equal(resolveCalls, 0);
  assert.deepEqual(await authenticate({ cookie: "better-auth.session_token=valid" }), { accountId: "account-42" });
  assert.equal(resolveCalls, 1);
});
