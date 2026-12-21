import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { startBetterAuthRuntime } from "./better-auth-runtime.js";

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
    assert.ok(firstActor?.playerId.startsWith("character-for-"));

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
    resolvePlayerId: async () => undefined,
  } as const;

  await assert.rejects(startBetterAuthRuntime(base), /BETTER_AUTH_SECRET_TOO_SHORT/);
  await assert.rejects(
    startBetterAuthRuntime({
      ...base,
      secret: "idle-v2-test-secret-that-is-long-enough-2026",
      schemaName: 'auth"; DROP SCHEMA public; --',
    }),
    /INVALID_AUTH_SCHEMA_NAME/,
  );
});
