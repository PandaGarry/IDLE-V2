import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { startBetterAuthRuntime } from "./better-auth-runtime.js";
import { createGameApplication } from "./game-application.js";
import { createGameHttpServer } from "./http-api.js";

const databaseUrl = process.env.DATABASE_URL;

test("Better Auth persists cookie sessions across runtime restart and supports revocation", { skip: !databaseUrl }, async () => {
  const schemaName = `auth_test_${randomUUID().replaceAll("-", "")}`;
  const cleanupPool = new Pool({ connectionString: databaseUrl as string, max: 1 });
  let closeRuntime: (() => Promise<void>) | undefined;

  try {
    const options = {
      connectionString: databaseUrl as string,
      secret: "idle-v2-test-secret-that-is-long-enough-2026",
      baseURL: "http://localhost:3000",
      trustedOrigins: ["http://localhost:3000"],
      schemaName,
      useSecureCookies: false,
      onPoolError: () => undefined,
      resolvePlayerId: async (accountId: string) => `character-for-${accountId}`,
    } as const;

    const first = await startBetterAuthRuntime(options);
    closeRuntime = first.close;
    const signup = await first.auth.api.signUpEmail({
      returnHeaders: true,
      body: {
        name: "IDLE Runtime Test",
        email: `idle-${randomUUID()}@example.test`,
        password: "TestPassword-2026!",
      },
    });
    const cookieHeader = signup.headers.getSetCookie()
      .map((cookie) => cookie.split(";")[0])
      .join("; ");
    assert.ok(cookieHeader.includes("better-auth.session_token="));

    const firstActor = await first.authenticate({ cookie: cookieHeader });
    assert.ok(firstActor?.playerId?.startsWith("character-for-"));

    await first.close();
    closeRuntime = undefined;

    const restarted = await startBetterAuthRuntime(options);
    closeRuntime = restarted.close;
    const afterRestart = await restarted.authenticate({ cookie: cookieHeader });
    assert.deepEqual(afterRestart, firstActor);

    await restarted.auth.api.signOut({
      headers: new Headers({ cookie: cookieHeader }),
    });
    assert.equal(await restarted.authenticate({ cookie: cookieHeader }), undefined);
  } finally {
    await closeRuntime?.();
    await cleanupPool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`).catch(() => undefined);
    await cleanupPool.end();
  }
});

test("Better Auth runtime rejects unsafe schema names and weak secrets before connecting", async () => {
  const base = {
    connectionString: "postgres://invalid",
    secret: "short",
    baseURL: "http://localhost:3000",
    trustedOrigins: ["http://localhost:3000"],
    onPoolError: () => undefined,
    resolvePlayerId: async () => undefined,
  } as const;

  await assert.rejects(startBetterAuthRuntime(base), /BETTER_AUTH_SECRET_TOO_SHORT/);
  const strongSecret = "idle-v2-test-secret-that-is-long-enough-2026";
  await assert.rejects(
    startBetterAuthRuntime({
      ...base,
      secret: strongSecret,
      schemaName: 'auth"; DROP SCHEMA public; --',
    }),
    /INVALID_AUTH_SCHEMA_NAME/,
  );
  await assert.rejects(
    startBetterAuthRuntime({
      ...base,
      secret: strongSecret,
      baseURL: "http://game.example",
      trustedOrigins: ["http://game.example"],
    }),
    /BETTER_AUTH_BASE_URL_MUST_USE_HTTPS/,
  );
  await assert.rejects(
    startBetterAuthRuntime({
      ...base,
      secret: strongSecret,
      baseURL: "https://game.example",
      trustedOrigins: ["https://game.example"],
      useSecureCookies: false,
    }),
    /INSECURE_AUTH_COOKIES_NOT_ALLOWED/,
  );
  await assert.rejects(
    startBetterAuthRuntime({
      ...base,
      secret: strongSecret,
      baseURL: "https://game.example",
      trustedOrigins: ["https://game.example", "http://localhost:3000"],
    }),
    /INVALID_BETTER_AUTH_TRUSTED_ORIGIN/,
  );
});

test("Better Auth HTTP routes issue cookie sessions and game commands enforce trusted origins", { skip: !databaseUrl }, async () => {
  const schemaName = `auth_http_test_${randomUUID().replaceAll("-", "")}`;
  const cleanupPool = new Pool({ connectionString: databaseUrl as string, max: 1 });
  let closeAuth: (() => Promise<void>) | undefined;
  let closeServer: (() => Promise<void>) | undefined;

  try {
    const auth = await startBetterAuthRuntime({
      connectionString: databaseUrl as string,
      secret: "idle-v2-http-test-secret-long-enough-2026",
      baseURL: "http://localhost:3000",
      trustedOrigins: ["http://localhost:3000"],
      schemaName,
      useSecureCookies: false,
      onPoolError: () => undefined,
      resolvePlayerId: async (accountId) => `character-for-${accountId}`,
    });
    closeAuth = auth.close;

    const server = createGameHttpServer({
      application: createGameApplication(),
      authenticate: auth.authenticate,
      authHandler: auth.handler,
      isTrustedOrigin: auth.isTrustedOrigin,
    });
    closeServer = () => server.close();

    const signup = await server.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      payload: {
        name: "IDLE HTTP Test",
        email: `idle-http-${randomUUID()}@example.test`,
        password: "TestPassword-2026!",
      },
    });
    assert.equal(signup.statusCode, 200);
    const rawCookies = signup.headers["set-cookie"];
    const cookieHeader = (Array.isArray(rawCookies) ? rawCookies : [rawCookies])
      .filter((cookie): cookie is string => typeof cookie === "string")
      .map((cookie) => cookie.split(";")[0])
      .join("; ");
    assert.ok(cookieHeader.includes("better-auth.session_token="));

    const discovery = await server.inject({
      method: "GET",
      url: "/v1/world/targets/node.oak-01/interactions",
      headers: { cookie: cookieHeader },
    });
    assert.equal(discovery.statusCode, 200);
    const [interaction] = discovery.json();
    assert.equal(interaction.id, "interaction.gather-wood");

    const command = {
      targetId: interaction.targetId,
      expectedTargetVersion: interaction.targetVersion,
      idempotencyKey: "better-auth-http-gather",
    };
    const untrusted = await server.inject({
      method: "POST",
      url: `/v1/interactions/${interaction.id}/execute`,
      headers: {
        cookie: cookieHeader,
        origin: "https://attacker.example",
        "content-type": "application/json",
      },
      payload: command,
    });
    assert.equal(untrusted.statusCode, 403);
    assert.deepEqual(untrusted.json(), { error: { code: "UNTRUSTED_ORIGIN" } });

    const trusted = await server.inject({
      method: "POST",
      url: `/v1/interactions/${interaction.id}/execute`,
      headers: {
        cookie: cookieHeader,
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      payload: command,
    });
    assert.equal(trusted.statusCode, 200);
    assert.equal(trusted.json().current.inventory.items["item.wood"], 1);

    const signout = await server.inject({
      method: "POST",
      url: "/api/auth/sign-out",
      headers: {
        cookie: cookieHeader,
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      payload: {},
    });
    assert.equal(signout.statusCode, 200);

    const revoked = await server.inject({
      method: "GET",
      url: "/v1/world/targets/node.oak-01/interactions",
      headers: { cookie: cookieHeader },
    });
    assert.equal(revoked.statusCode, 401);
  } finally {
    await closeServer?.();
    await closeAuth?.();
    await cleanupPool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`).catch(() => undefined);
    await cleanupPool.end();
  }
});
