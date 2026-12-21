import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { startGameServerRuntime } from "./server-runtime.js";

const databaseUrl = process.env.DATABASE_URL;

test("composed game runtime serves health and authenticated commands, then shuts down cleanly", { skip: !databaseUrl }, async () => {
  const migration = readFileSync(
    new URL("../../../../packages/world-domain/migrations/0001_world_state.sql", import.meta.url),
    "utf8",
  );
  const targetId = `server-runtime-${randomUUID()}`;
  const runtime = await startGameServerRuntime({
    connectionString: databaseUrl as string,
    migrations: [{ id: "0001_world_state", sql: migration }],
    host: "127.0.0.1",
    port: 0,
    maxConnections: 2,
    authenticate: async (headers) =>
      headers.authorization === "Bearer runtime-player" ? { playerId: "runtime-player" } : undefined,
    onPoolError: () => undefined,
  });
  const fixturePool = new Pool({ connectionString: databaseUrl as string, max: 1 });

  try {
    await fixturePool.query(
      "INSERT INTO world_resource_node (id, kind, remaining, version) VALUES ($1, 'tree', 2, 1)",
      [targetId],
    );
    assert.equal(await runtime.health(), true);

    const health = await fetch(new URL("/healthz", runtime.address));
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: "ok" });

    const denied = await fetch(new URL(`/v1/world/targets/${targetId}/interactions`, runtime.address));
    assert.equal(denied.status, 401);

    const allowed = await fetch(new URL(`/v1/world/targets/${targetId}/interactions`, runtime.address), {
      headers: { authorization: "Bearer runtime-player" },
    });
    assert.equal(allowed.status, 200);
    assert.deepEqual((await allowed.json() as Array<{ id: string }>).map((item) => item.id), [
      "interaction.gather-wood",
    ]);
  } finally {
    const firstClose = runtime.close();
    const secondClose = runtime.close();
    assert.equal(firstClose, secondClose);
    await firstClose;
    await fixturePool.query("DELETE FROM world_resource_node WHERE id = $1", [targetId]);
    await fixturePool.end();
  }

  assert.equal(await runtime.health(), false);
});

test("HTTP runtime rejects invalid listen options before opening PostgreSQL", async () => {
  await assert.rejects(
    startGameServerRuntime({
      connectionString: "postgres://invalid",
      migrations: [],
      port: 65_536,
      authenticate: async () => undefined,
      onPoolError: () => undefined,
    }),
    /INVALID_HTTP_RUNTIME_OPTIONS/,
  );
});
