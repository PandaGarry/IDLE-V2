import test from "node:test";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { PostgresWorldRepository } from "../../../packages/world-domain/src/postgres-world-repository.js";
import { applyMigrations } from "../../../packages/world-domain/src/migrations.js";
import { gatherResource, type GatherCommand } from "../../../packages/world-domain/src/world.js";

const databaseUrl = process.env.DATABASE_URL;

test("PostgreSQL repository preserves atomic world-state invariants", { skip: !databaseUrl }, async (t) => {
  const pool = new Pool({ connectionString: databaseUrl as string, max: 8 });
  const repository = new PostgresWorldRepository(pool);
  const migration = readFileSync(
    new URL("../../../../packages/world-domain/migrations/0001_world_state.sql", import.meta.url),
    "utf8",
  );
  await applyMigrations(pool, [{ id: "0001_world_state", sql: migration }]);

  async function reset(nodes: Array<{ id: string; kind: "tree" | "berry-bush"; remaining: number; version: number }>) {
    await pool.query("TRUNCATE world_idempotency_receipt, player_inventory_item, player_inventory, world_resource_node");
    for (const node of nodes) {
      await pool.query(
        "INSERT INTO world_resource_node (id, kind, remaining, version) VALUES ($1, $2, $3, $4)",
        [node.id, node.kind, node.remaining, node.version],
      );
    }
  }

  function command(playerId: string, targetId: string, key: string, version = 1): GatherCommand {
    return { playerId, resourceKind: "wood", targetId, expectedTargetVersion: version, idempotencyKey: key };
  }

  try {
    await t.test("concurrent migration runners apply one migration exactly once", async () => {
      const migrationDefinition = {
        id: "runner_concurrent",
        sql: "CREATE TABLE idle_migration_concurrency_probe (id INTEGER PRIMARY KEY)",
      } as const;
      const results = await Promise.all([
        applyMigrations(pool, [migrationDefinition]),
        applyMigrations(pool, [migrationDefinition]),
      ]);
      assert.equal(results.flat().length, 1);
      const table = await pool.query("SELECT to_regclass('idle_migration_concurrency_probe') AS name");
      assert.equal(table.rows[0]?.name, "idle_migration_concurrency_probe");
    });

    await t.test("migration checksum drift is rejected", async () => {
      await assert.rejects(
        applyMigrations(pool, [{
          id: "runner_concurrent",
          sql: "CREATE TABLE idle_migration_concurrency_probe (id BIGINT PRIMARY KEY)",
        }]),
        /MIGRATION_CHECKSUM_MISMATCH:runner_concurrent/,
      );
    });

    await t.test("failed migration rolls back SQL and does not advance the ledger", async () => {
      await assert.rejects(
        applyMigrations(pool, [{
          id: "runner_rollback",
          sql: "CREATE TABLE idle_migration_should_rollback (id INTEGER); SELECT 1 / 0",
        }]),
      );
      const result = await pool.query(
        "SELECT to_regclass('idle_migration_should_rollback') AS table_name, count(*)::int AS ledger_count FROM idle_schema_migrations WHERE migration_id = $1",
        ["runner_rollback"],
      );
      assert.equal(result.rows[0]?.table_name, null);
      assert.equal(result.rows[0]?.ledger_count, 0);
    });

    await t.test("bounded reads return only the requested node and one consistent player inventory projection", async () => {
      await reset([
        { id: "node-bounded-a", kind: "tree", remaining: 3, version: 4 },
        { id: "node-bounded-b", kind: "berry-bush", remaining: 2, version: 7 },
      ]);
      await gatherResource(repository, {
        playerId: "bounded-player",
        resourceKind: "wood",
        targetId: "node-bounded-a",
        expectedTargetVersion: 4,
        idempotencyKey: "bounded-read-seed",
      });

      const node = await repository.readResourceNode("node-bounded-b");
      assert.deepEqual(node, {
        id: "node-bounded-b",
        kind: "berry-bush",
        remaining: 2,
        version: 7,
      });
      assert.equal(await repository.readResourceNode("missing-node"), undefined);

      const projection = await repository.readGatherState("node-bounded-a", "bounded-player");
      assert.equal(projection.node?.remaining, 2);
      assert.equal(projection.node?.version, 5);
      assert.equal(projection.inventory?.version, 1);
      assert.deepEqual(projection.inventory?.items, { "item.wood": 1 });

      const emptyProjection = await repository.readGatherState("missing-node", "new-player");
      assert.equal(emptyProjection.node, undefined);
      assert.equal(emptyProjection.inventory, undefined);
    });

    await t.test("counter exhaustion rolls back resource, inventory and receipt changes", async () => {
      const maximum = Number.MAX_SAFE_INTEGER;

      await t.test("resource version cannot overflow", async () => {
        await reset([{ id: "node-version-limit", kind: "tree", remaining: 2, version: maximum }]);
        await assert.rejects(
          gatherResource(repository, command("player-version-limit", "node-version-limit", "version-limit", maximum)),
          /WORLD_VERSION_EXHAUSTED/,
        );
        const node = await repository.readResourceNode("node-version-limit");
        assert.equal(node?.remaining, 2);
        assert.equal(node?.version, maximum);
        assert.equal(await repository.getReceipt("version-limit"), undefined);
      });

      await t.test("inventory aggregate version cannot overflow", async () => {
        await reset([{ id: "node-inventory-version-limit", kind: "tree", remaining: 2, version: 1 }]);
        await pool.query(
          "INSERT INTO player_inventory (player_id, version) VALUES ($1, $2)",
          ["player-inventory-version-limit", maximum],
        );
        await assert.rejects(
          gatherResource(repository, command("player-inventory-version-limit", "node-inventory-version-limit", "inventory-version-limit")),
          /INVENTORY_VERSION_EXHAUSTED/,
        );
        const node = await repository.readResourceNode("node-inventory-version-limit");
        const projection = await repository.readGatherState("node-inventory-version-limit", "player-inventory-version-limit");
        assert.equal(node?.remaining, 2);
        assert.equal(node?.version, 1);
        assert.equal(projection.inventory?.version, maximum);
        assert.deepEqual(projection.inventory?.items, {});
        assert.equal(await repository.getReceipt("inventory-version-limit"), undefined);
      });

      await t.test("inventory item quantity cannot overflow", async () => {
        await reset([{ id: "node-item-limit", kind: "tree", remaining: 2, version: 1 }]);
        await pool.query(
          "INSERT INTO player_inventory (player_id, version) VALUES ($1, 0)",
          ["player-item-limit"],
        );
        await pool.query(
          "INSERT INTO player_inventory_item (player_id, item_id, quantity) VALUES ($1, $2, $3)",
          ["player-item-limit", "item.wood", maximum],
        );
        await assert.rejects(
          gatherResource(repository, command("player-item-limit", "node-item-limit", "item-limit")),
          /INVENTORY_QUANTITY_EXHAUSTED/,
        );
        const node = await repository.readResourceNode("node-item-limit");
        const projection = await repository.readGatherState("node-item-limit", "player-item-limit");
        assert.equal(node?.remaining, 2);
        assert.equal(node?.version, 1);
        assert.equal(projection.inventory?.version, 0);
        assert.equal(projection.inventory?.items["item.wood"], maximum);
        assert.equal(await repository.getReceipt("item-limit"), undefined);
      });
    });

    await t.test("independent resource nodes commit concurrently", async () => {
      await reset([
        { id: "node-a", kind: "tree", remaining: 2, version: 1 },
        { id: "node-b", kind: "tree", remaining: 2, version: 1 },
      ]);
      const results = await Promise.all([
        gatherResource(repository, command("player-a", "node-a", "independent-a")),
        gatherResource(repository, command("player-b", "node-b", "independent-b")),
      ]);
      assert.equal(results.length, 2);
      const state = await repository.read();
      assert.equal(state.nodes["node-a"]?.remaining, 1);
      assert.equal(state.nodes["node-b"]?.remaining, 1);
      assert.equal(state.inventories["player-a"]?.items["item.wood"], 1);
      assert.equal(state.inventories["player-b"]?.items["item.wood"], 1);
    });

    await t.test("concurrent updates to one player's inventory serialize without lost increments", async () => {
      await reset([
        { id: "node-shared-a", kind: "tree", remaining: 2, version: 1 },
        { id: "node-shared-b", kind: "tree", remaining: 2, version: 1 },
      ]);
      await Promise.all([
        gatherResource(repository, command("same-player", "node-shared-a", "shared-inventory-a")),
        gatherResource(repository, command("same-player", "node-shared-b", "shared-inventory-b")),
      ]);
      const state = await repository.read();
      assert.equal(state.inventories["same-player"]?.version, 2);
      assert.equal(state.inventories["same-player"]?.items["item.wood"], 2);
    });

    await t.test("concurrent reuse of one idempotency key for different commands rolls back the loser", async () => {
      await reset([
        { id: "node-key-a", kind: "tree", remaining: 2, version: 1 },
        { id: "node-key-b", kind: "tree", remaining: 2, version: 1 },
      ]);
      const results = await Promise.allSettled([
        gatherResource(repository, command("same-player", "node-key-a", "collision-key")),
        gatherResource(repository, command("same-player", "node-key-b", "collision-key")),
      ]);
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      const rejected = results.find((result) => result.status === "rejected");
      assert.ok(rejected && rejected.status === "rejected");
      assert.match(String(rejected.reason), /IDEMPOTENCY_KEY_REUSED/);
      const state = await repository.read();
      assert.equal(Number(state.nodes["node-key-a"]?.remaining === 1) + Number(state.nodes["node-key-b"]?.remaining === 1), 1);
      assert.equal(state.inventories["same-player"]?.items["item.wood"], 1);
    });

    await t.test("last resource contention has exactly one winner", async () => {
      await reset([{ id: "node-last", kind: "tree", remaining: 1, version: 1 }]);
      const results = await Promise.allSettled([
        gatherResource(repository, command("player-a", "node-last", "last-a")),
        gatherResource(repository, command("player-b", "node-last", "last-b")),
      ]);
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      assert.equal(results.filter((result) => result.status === "rejected").length, 1);
      const state = await repository.read();
      assert.equal(state.nodes["node-last"]?.remaining, 0);
      const totalWood = Object.values(state.inventories).reduce((sum, inventory) => sum + (inventory.items["item.wood"] ?? 0), 0);
      assert.equal(totalWood, 1);
    });

    await t.test("concurrent identical idempotency key grants exactly once", async () => {
      await reset([{ id: "node-idem", kind: "tree", remaining: 2, version: 1 }]);
      const same = command("player-a", "node-idem", "same-request");
      const results = await Promise.all([gatherResource(repository, same), gatherResource(repository, same)]);
      assert.equal(results.filter((result) => result.replayed).length, 1);
      const state = await repository.read();
      assert.equal(state.nodes["node-idem"]?.remaining, 1);
      assert.equal(state.inventories["player-a"]?.items["item.wood"], 1);
    });

    await t.test("inventory failure rolls back the resource update", async () => {
      await reset([{ id: "node-rollback", kind: "tree", remaining: 2, version: 1 }]);
      await pool.query(`
        CREATE OR REPLACE FUNCTION reject_test_inventory_item() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF NEW.item_id = 'item.wood' THEN RAISE EXCEPTION 'forced inventory failure'; END IF;
          RETURN NEW;
        END $$`);
      await pool.query("CREATE TRIGGER reject_test_inventory_item BEFORE INSERT OR UPDATE ON player_inventory_item FOR EACH ROW EXECUTE FUNCTION reject_test_inventory_item()");
      try {
        await assert.rejects(gatherResource(repository, command("player-a", "node-rollback", "rollback-request")), /forced inventory failure/);
      } finally {
        await pool.query("DROP TRIGGER IF EXISTS reject_test_inventory_item ON player_inventory_item");
        await pool.query("DROP FUNCTION IF EXISTS reject_test_inventory_item()");
      }
      const state = await repository.read();
      assert.equal(state.nodes["node-rollback"]?.remaining, 2);
      assert.equal(state.nodes["node-rollback"]?.version, 1);
      assert.equal(state.inventories["player-a"], undefined);
      assert.equal(await repository.getReceipt(JSON.stringify(["player-a", "rollback-request"])), undefined);
    });

    await t.test("state and receipt survive repository recreation", async () => {
      await reset([{ id: "node-restart", kind: "tree", remaining: 2, version: 1 }]);
      const request = command("player-a", "node-restart", "restart-request");
      await gatherResource(repository, request);
      const restartedPool = new Pool({ connectionString: databaseUrl as string, max: 2 });
      try {
        const secondRepository = new PostgresWorldRepository(restartedPool);
        const retry = await gatherResource(secondRepository, request);
        assert.equal(retry.replayed, true);
        assert.equal(retry.current.node?.remaining, 1);
        assert.equal(retry.current.inventory?.items["item.wood"], 1);
      } finally {
        await restartedPool.end();
      }
    });

    await t.test("a committed receipt survives a real child-process exit and fresh-process retry", async () => {
      await reset([{ id: "node-process-restart", kind: "tree", remaining: 2, version: 1 }]);
      const childScript = `
        import { Pool } from "pg";
        import { PostgresWorldRepository } from "./dist/packages/world-domain/src/postgres-world-repository.js";
        import { gatherResource } from "./dist/packages/world-domain/src/world.js";
        const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
        try {
          await gatherResource(new PostgresWorldRepository(pool), {
            playerId: "process-player", resourceKind: "wood", targetId: "node-process-restart",
            expectedTargetVersion: 1, idempotencyKey: "process-restart-key"
          });
        } finally {
          await pool.end();
        }
      `;
      const child = spawnSync(process.execPath, ["--input-type=module", "-e", childScript], {
        cwd: process.cwd(), env: process.env, encoding: "utf8",
      });
      assert.equal(child.status, 0, child.stderr || child.stdout);
      const retry = await gatherResource(repository, {
        playerId: "process-player", resourceKind: "wood", targetId: "node-process-restart",
        expectedTargetVersion: 1, idempotencyKey: "process-restart-key",
      });
      assert.equal(retry.replayed, true);
      assert.equal(retry.current.node?.remaining, 1);
      assert.equal(retry.current.inventory?.items["item.wood"], 1);
    });

    await t.test("a broken client connection rolls back its open transaction and the pool recovers", async () => {
      await reset([{ id: "node-disconnect", kind: "tree", remaining: 2, version: 1 }]);
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query(
          "UPDATE world_resource_node SET remaining = remaining - 1, version = version + 1 WHERE id = $1 AND version = 1",
          ["node-disconnect"],
        );
      } finally {
        // Destroy the socket instead of returning a connection with an open transaction.
        client.release(true);
      }
      const stateAfterDisconnect = await repository.read();
      assert.equal(stateAfterDisconnect.nodes["node-disconnect"]?.remaining, 2);
      assert.equal(stateAfterDisconnect.nodes["node-disconnect"]?.version, 1);
      const retry = await gatherResource(repository, command("disconnect-player", "node-disconnect", "after-disconnect"));
      assert.equal(retry.current.node?.remaining, 1);
      assert.equal(retry.current.inventory?.items["item.wood"], 1);
    });

    await t.test("an ungraceful process exit before COMMIT rolls back the open transaction", async () => {
      await reset([{ id: "node-process-crash", kind: "tree", remaining: 2, version: 1 }]);
      const crashScript = `
        import { Pool } from "pg";
        const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
        const client = await pool.connect();
        await client.query("BEGIN");
        await client.query("UPDATE world_resource_node SET remaining = remaining - 1, version = version + 1 WHERE id = 'node-process-crash' AND version = 1");
        process.exit(23);
      `;
      const child = spawnSync(process.execPath, ["--input-type=module", "-e", crashScript], {
        cwd: process.cwd(), env: process.env, encoding: "utf8",
      });
      assert.equal(child.status, 23, child.stderr || child.stdout);
      const state = await repository.read();
      assert.equal(state.nodes["node-process-crash"]?.remaining, 2);
      assert.equal(state.nodes["node-process-crash"]?.version, 1);
      assert.equal(state.inventories["process-player"], undefined);
      const receipts = await pool.query(
        "SELECT count(*)::int AS count FROM world_idempotency_receipt WHERE target_id = $1",
        ["node-process-crash"],
      );
      assert.equal(receipts.rows[0]?.count, 0);
    });

    await t.test("terminating a backend mid-transaction rolls back and the pool reconnects", async () => {
      await reset([{ id: "node-connection-drop", kind: "tree", remaining: 2, version: 1 }]);
      const client = await pool.connect();
      // A backend termination is expected to emit a client error after the query rejects.
      client.on("error", () => undefined);
      try {
        await client.query("BEGIN");
        await client.query(
          "UPDATE world_resource_node SET remaining = remaining - 1, version = version + 1 WHERE id = $1 AND version = 1",
          ["node-connection-drop"],
        );
        const pidResult = await client.query("SELECT pg_backend_pid() AS pid");
        const backendPid = Number(pidResult.rows[0]?.pid);
        assert.ok(Number.isInteger(backendPid) && backendPid > 0);
        const terminated = await pool.query("SELECT pg_terminate_backend($1, 5000) AS terminated", [backendPid]);
        assert.equal(terminated.rows[0]?.terminated, true);
        await assert.rejects(client.query("SELECT 1"));
      } finally {
        client.release(true);
      }
      const recovered = await pool.query("SELECT 1 AS value");
      assert.equal(recovered.rows[0]?.value, 1);
      const state = await repository.read();
      assert.equal(state.nodes["node-connection-drop"]?.remaining, 2);
      assert.equal(state.nodes["node-connection-drop"]?.version, 1);
      assert.equal(state.inventories["player-a"], undefined);
      const receipts = await pool.query(
        "SELECT count(*)::int AS count FROM world_idempotency_receipt WHERE target_id = $1",
        ["node-connection-drop"],
      );
      assert.equal(receipts.rows[0]?.count, 0);
    });

    await t.test("a retry after a committed but lost response replays the durable receipt", async () => {
      await reset([{ id: "node-lost-response", kind: "tree", remaining: 2, version: 1 }]);
      const request = command("player-a", "node-lost-response", "lost-response");
      const responseLostRepository = {
        read: () => repository.read(),
        readResourceNode: (targetId: string) => repository.readResourceNode(targetId),
        readGatherState: (targetId: string, playerId: string) => repository.readGatherState(targetId, playerId),
        getReceipt: (key: string) => repository.getReceipt(key),
        commitGather: async (value: Parameters<typeof repository.commitGather>[0]) => {
          await repository.commitGather(value);
          throw new Error("simulated response loss after commit");
        },
      };
      await assert.rejects(gatherResource(responseLostRepository, request), /simulated response loss/);
      const retry = await gatherResource(repository, request);
      assert.equal(retry.replayed, true);
      assert.equal(retry.current.node?.remaining, 1);
      assert.equal(retry.current.inventory?.items["item.wood"], 1);
    });
  } finally {
    await pool.end();
  }
});
