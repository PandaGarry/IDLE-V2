import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { startAuthenticatedGameServerRuntime } from "./authenticated-server-runtime.js";

const databaseUrl = process.env.DATABASE_URL;

test("composed game server authenticates real Better Auth sessions and enforces origin policy", { skip: !databaseUrl }, async () => {
  const schemaName = `auth_composed_test_${randomUUID().replaceAll("-", "")}`;
  const targetId = `runtime-tree-${randomUUID()}`;
  const cleanupPool = new Pool({ connectionString: databaseUrl as string, max: 1 });
  const idempotencyKey = `composed-runtime-gather-${randomUUID()}`;
  let playerId: string | undefined;
  let secondPlayerId: string | undefined;
  let accountId: string | undefined;
  let secondAccountId: string | undefined;
  let closeRuntime: (() => Promise<void>) | undefined;

  try {
    const migration = readFileSync(
      new URL("../../../../packages/world-domain/migrations/0001_world_state.sql", import.meta.url),
      "utf8",
    );
    const runtime = await startAuthenticatedGameServerRuntime({
      connectionString: databaseUrl as string,
      migrations: [{ id: "0001_world_state", sql: migration }],
      host: "127.0.0.1",
      port: 0,
      maxConnections: 3,
      onPoolError: () => undefined,
      betterAuth: {
        secret: "idle-v2-composed-test-secret-long-enough-2026",
        baseURL: "http://localhost:3000",
        trustedOrigins: ["http://localhost:3000"],
        schemaName,
        useSecureCookies: false,
      },
    });
    closeRuntime = runtime.close;

    await cleanupPool.query(
      "INSERT INTO world_resource_node (id, kind, remaining, version) VALUES ($1, 'tree', 2, 1)",
      [targetId],
    );
    assert.equal(await runtime.health(), true);

    const signup = await fetch(new URL("/api/auth/sign-up/email", runtime.address), {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: "IDLE Composed Runtime",
        email: `idle-composed-${randomUUID()}@example.test`,
        password: "TestPassword-2026!",
      }),
    });
    assert.equal(signup.status, 200);
    const signupBody = await signup.json() as { user?: { id?: string } };
    const signupAccountId = signupBody.user?.id;
    assert.ok(signupAccountId);
    accountId = signupAccountId;
    const cookieHeader = signup.headers.getSetCookie()
      .map((cookie) => cookie.split(";")[0])
      .join("; ");
    assert.ok(cookieHeader.includes("better-auth.session_token="));

    const initialSlots = await fetch(new URL("/v1/account/characters", runtime.address), { headers: { cookie: cookieHeader } });
    assert.equal(initialSlots.status, 200);
    const initialSlotBody = await initialSlots.json() as { slots: Array<{ status: string }> };
    assert.deepEqual(initialSlotBody.slots.map((slot) => slot.status), ["available", "locked", "locked"]);

    const gameplayBeforeCharacter = await fetch(new URL(`/v1/world/targets/${targetId}/interactions`, runtime.address), { headers: { cookie: cookieHeader } });
    assert.equal(gameplayBeforeCharacter.status, 409);
    assert.deepEqual(await gameplayBeforeCharacter.json(), { error: { code: "CHARACTER_REQUIRED" } });

    const createdCharacter = await fetch(new URL("/v1/account/characters", runtime.address), {
      method: "POST", headers: { cookie: cookieHeader, "content-type": "application/json" },
      body: JSON.stringify({ displayName: "First Hero", accountId: "attacker-controlled" }),
    });
    assert.equal(createdCharacter.status, 400);
    const created = await fetch(new URL("/v1/account/characters", runtime.address), {
      method: "POST", headers: { cookie: cookieHeader, "content-type": "application/json" },
      body: JSON.stringify({ displayName: "First Hero" }),
    });
    assert.equal(created.status, 200);
    const createdBody = await created.json() as { character: { id: string } };
    playerId = createdBody.character.id;
    const repeatedCreate = await fetch(new URL("/v1/account/characters", runtime.address), {
      method: "POST", headers: { cookie: cookieHeader, "content-type": "application/json" },
      body: JSON.stringify({ displayName: "Ignored Retry Name" }),
    });
    assert.equal(repeatedCreate.status, 200);
    const repeatedBody = await repeatedCreate.json() as { character: { id: string }; created: boolean };
    assert.equal(repeatedBody.created, false);
    assert.equal(repeatedBody.character.id, playerId);
    const occupiedSlots = await fetch(new URL("/v1/account/characters", runtime.address), { headers: { cookie: cookieHeader } });
    const occupiedBody = await occupiedSlots.json() as { slots: Array<{ status: string }> };
    assert.deepEqual(occupiedBody.slots.map((slot) => slot.status), ["occupied", "locked", "locked"]);

    const secondSignup = await fetch(new URL("/api/auth/sign-up/email", runtime.address), {
      method: "POST",
      headers: { origin: "http://localhost:3000", "content-type": "application/json" },
      body: JSON.stringify({
        name: "IDLE Second Account",
        email: `idle-second-${randomUUID()}@example.test`,
        password: "TestPassword-2026!",
      }),
    });
    assert.equal(secondSignup.status, 200);
    const secondSignupBody = await secondSignup.json() as { user?: { id?: string } };
    const secondSignupAccountId = secondSignupBody.user?.id;
    assert.ok(secondSignupAccountId);
    secondAccountId = secondSignupAccountId;
    const secondCookies = secondSignup.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");
    const secondSlotsResponse = await fetch(new URL("/v1/account/characters", runtime.address), { headers: { cookie: secondCookies } });
    assert.equal(secondSlotsResponse.status, 200);
    const secondSlots = await secondSlotsResponse.json() as { slots: Array<{ status: string }> };
    assert.deepEqual(secondSlots.slots.map((slot) => slot.status), ["available", "locked", "locked"]);
    const secondGameplayBeforeCharacter = await fetch(new URL(`/v1/world/targets/${targetId}/interactions`, runtime.address), { headers: { cookie: secondCookies } });
    assert.equal(secondGameplayBeforeCharacter.status, 409);
    const secondCreated = await fetch(new URL("/v1/account/characters", runtime.address), {
      method: "POST",
      headers: { cookie: secondCookies, "content-type": "application/json" },
      body: JSON.stringify({ displayName: "Second Hero" }),
    });
    assert.equal(secondCreated.status, 200);
    const secondCreatedBody = await secondCreated.json() as { character: { id: string } };
    secondPlayerId = secondCreatedBody.character.id;
    assert.notEqual(secondPlayerId, playerId);

    const discovery = await fetch(
      new URL(`/v1/world/targets/${targetId}/interactions`, runtime.address),
      { headers: { cookie: cookieHeader } },
    );
    assert.equal(discovery.status, 200);
    const [interaction] = await discovery.json() as Array<{
      id: string;
      targetId: string;
      targetVersion: number;
    }>;
    assert.ok(interaction);
    assert.equal(interaction.id, "interaction.gather-wood");

    const command = {
      targetId,
      expectedTargetVersion: interaction.targetVersion,
      idempotencyKey,
    };
    const untrusted = await fetch(
      new URL(`/v1/interactions/${interaction.id}/execute`, runtime.address),
      {
        method: "POST",
        headers: {
          cookie: cookieHeader,
          origin: "https://attacker.example",
          "content-type": "application/json",
        },
        body: JSON.stringify(command),
      },
    );
    assert.equal(untrusted.status, 403);

    const gathered = await fetch(
      new URL(`/v1/interactions/${interaction.id}/execute`, runtime.address),
      {
        method: "POST",
        headers: {
          cookie: cookieHeader,
          origin: "http://localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify(command),
      },
    );
    assert.equal(gathered.status, 200);
    const result = await gathered.json() as {
      current: { inventory: { items: Record<string, number> } };
    };
    assert.equal(result.current.inventory.items["item.wood"], 1);

    const signout = await fetch(new URL("/api/auth/sign-out", runtime.address), {
      method: "POST",
      headers: {
        cookie: cookieHeader,
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: "{}",
    });
    assert.equal(signout.status, 200);

    const revoked = await fetch(
      new URL(`/v1/world/targets/${targetId}/interactions`, runtime.address),
      { headers: { cookie: cookieHeader } },
    );
    assert.equal(revoked.status, 401);

    const firstClose = runtime.close();
    const secondClose = runtime.close();
    assert.equal(firstClose, secondClose);
    await firstClose;
    closeRuntime = undefined;
    assert.equal(await runtime.health(), false);
  } finally {
    await closeRuntime?.();
    const characterIds = [playerId, secondPlayerId].filter((id): id is string => Boolean(id));
    if (characterIds.length > 0) {
      await cleanupPool.query("DELETE FROM world_idempotency_receipt WHERE player_id = ANY($1::text[])", [characterIds]).catch(() => undefined);
      await cleanupPool.query("DELETE FROM player_inventory WHERE player_id = ANY($1::text[])", [characterIds]).catch(() => undefined);
      await cleanupPool.query("DELETE FROM player_character WHERE id = ANY($1::text[])", [characterIds]).catch(() => undefined);
    }
    const accountIds = [accountId, secondAccountId].filter((id): id is string => Boolean(id));
    if (accountIds.length > 0) {
      await cleanupPool.query("DELETE FROM game_account WHERE account_id = ANY($1::text[])", [accountIds]).catch(() => undefined);
    }
    await cleanupPool.query("DELETE FROM world_resource_node WHERE id = $1", [targetId]).catch(() => undefined);
    await cleanupPool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`).catch(() => undefined);
    await cleanupPool.end();
  }
});
