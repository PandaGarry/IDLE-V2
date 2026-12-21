import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startPostgresGameRuntime } from "./postgres-runtime.js";

const databaseUrl = process.env.DATABASE_URL;

test("PostgreSQL runtime applies migrations and owns a safe pool lifecycle", { skip: !databaseUrl }, async () => {
  const migration = readFileSync(
    new URL("../../../../packages/world-domain/migrations/0001_world_state.sql", import.meta.url),
    "utf8",
  );
  const poolErrors: Error[] = [];
  const runtime = await startPostgresGameRuntime({
    connectionString: databaseUrl as string,
    migrations: [{ id: "0001_world_state", sql: migration }],
    maxConnections: 2,
    onPoolError: (error) => poolErrors.push(error),
  });

  assert.equal(await runtime.health(), true);
  const state = await runtime.application.readWorld();
  assert.deepEqual(state.nodes, {});
  assert.deepEqual(state.inventories, {});

  const firstClose = runtime.close();
  const secondClose = runtime.close();
  assert.equal(firstClose, secondClose);
  await firstClose;
  await assert.rejects(runtime.health());
  assert.deepEqual(poolErrors, []);
});

test("PostgreSQL runtime closes its pool when startup migration fails", { skip: !databaseUrl }, async () => {
  await assert.rejects(
    startPostgresGameRuntime({
      connectionString: databaseUrl as string,
      migrations: [{ id: "broken_startup", sql: "SELECT 1 / 0" }],
      onPoolError: () => undefined,
    }),
  );
});
