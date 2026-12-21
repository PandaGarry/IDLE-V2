import { performance } from "node:perf_hooks";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { applyMigrations } from "../../../packages/world-domain/src/migrations.js";
import { PostgresWorldRepository } from "../../../packages/world-domain/src/postgres-world-repository.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL_REQUIRED");

const NODE_COUNT = 5_000;
const PLAYER_COUNT = 500;
const ITEMS_PER_PLAYER = 20;
const TARGETED_SAMPLES = 250;
const FULL_SNAPSHOT_SAMPLES = 20;

function percentile(sorted: readonly number[], ratio: number): number {
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1)] ?? 0;
}

function summarize(samples: readonly number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  const totalMs = samples.reduce((sum, value) => sum + value, 0);
  return {
    samples: samples.length,
    medianMs: Number(percentile(sorted, 0.5).toFixed(3)),
    p95Ms: Number(percentile(sorted, 0.95).toFixed(3)),
    meanMs: Number((totalMs / samples.length).toFixed(3)),
    operationsPerSecond: Number((samples.length / (totalMs / 1_000)).toFixed(1)),
  };
}

async function measure(count: number, operation: (index: number) => Promise<unknown>): Promise<number[]> {
  const samples: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const startedAt = performance.now();
    await operation(index);
    samples.push(performance.now() - startedAt);
  }
  return samples;
}

const pool = new Pool({ connectionString, max: 10, application_name: "idle-v2-world-read-benchmark" });
try {
  const migration = readFileSync(
    new URL("../../../../packages/world-domain/migrations/0001_world_state.sql", import.meta.url),
    "utf8",
  );
  await applyMigrations(pool, [{ id: "0001_world_state", sql: migration }]);
  await pool.query("TRUNCATE world_idempotency_receipt, player_inventory_item, player_inventory, world_resource_node");
  await pool.query(
    `INSERT INTO world_resource_node (id, kind, remaining, version)
     SELECT 'bench-node-' || value,
            CASE WHEN value % 2 = 0 THEN 'tree' ELSE 'berry-bush' END,
            5, 1
       FROM generate_series(1, $1) AS series(value)`,
    [NODE_COUNT],
  );
  await pool.query(
    `INSERT INTO player_inventory (player_id, version)
     SELECT 'bench-player-' || value, 0
       FROM generate_series(1, $1) AS series(value)`,
    [PLAYER_COUNT],
  );
  await pool.query(
    `INSERT INTO player_inventory_item (player_id, item_id, quantity)
     SELECT 'bench-player-' || player, 'item-' || item, player + item
       FROM generate_series(1, $1) AS players(player)
       CROSS JOIN generate_series(1, $2) AS items(item)`,
    [PLAYER_COUNT, ITEMS_PER_PLAYER],
  );

  const repository = new PostgresWorldRepository(pool);
  const versionResult = await pool.query("SELECT version() AS version");
  const postgresVersion = String(versionResult.rows[0]?.version ?? "unknown");

  // Warm up the same query paths before collecting the sample windows.
  await repository.read();
  await repository.readResourceNode("bench-node-1");
  await repository.readGatherState("bench-node-1", "bench-player-1");

  const fullSnapshot = await measure(FULL_SNAPSHOT_SAMPLES, async () => repository.read());
  const targetedNode = await measure(TARGETED_SAMPLES, async (index) =>
    repository.readResourceNode(`bench-node-${(index % NODE_COUNT) + 1}`));
  const playerProjection = await measure(TARGETED_SAMPLES, async (index) =>
    repository.readGatherState(
      `bench-node-${(index % NODE_COUNT) + 1}`,
      `bench-player-${(index % PLAYER_COUNT) + 1}`,
    ));

  const report = {
    benchmark: "idle-v2-bounded-world-read-v1",
    environment: {
      node: process.version,
      platform: process.platform,
      architecture: process.arch,
      postgres: postgresVersion,
    },
    dataset: {
      resourceNodes: NODE_COUNT,
      playerInventories: PLAYER_COUNT,
      inventoryItems: PLAYER_COUNT * ITEMS_PER_PLAYER,
    },
    results: {
      fullWorldSnapshot: summarize(fullSnapshot),
      targetedResourceNode: summarize(targetedNode),
      targetedNodeAndPlayerInventory: summarize(playerProjection),
    },
    note: "Diagnostic CI baseline only; not a production capacity guarantee or pass/fail threshold.",
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  await pool.end();
}
