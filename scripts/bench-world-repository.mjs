import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { Pool } from "pg";
import { applyMigrations } from "../dist/packages/world-domain/src/migrations.js";
import { PostgresWorldRepository } from "../dist/packages/world-domain/src/postgres-world-repository.js";
import { gatherResource } from "../dist/packages/world-domain/src/world.js";

const connectionString = process.env.BENCH_DATABASE_URL;
if (!connectionString) {
  throw new Error("BENCH_DATABASE_URL is required; use a dedicated disposable benchmark database.");
}

const prefix = `bench_${randomUUID().replaceAll("-", "")}`;
const pool = new Pool({ connectionString, max: 12, application_name: "idle-v2-world-benchmark" });
const sampleCount = Number(process.env.BENCH_SAMPLES ?? 1000);
const concurrency = Number(process.env.BENCH_CONCURRENCY ?? 8);
const operationsPerWorker = Number(process.env.BENCH_WRITES_PER_WORKER ?? 100);
const nodeCount = Number(process.env.BENCH_NODE_COUNT ?? 20000);
const playerCount = Number(process.env.BENCH_PLAYER_COUNT ?? 5000);

function positiveInteger(value, name, maximum) {
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new Error(`Invalid ${name}; expected integer between 1 and ${maximum}`);
  }
}

positiveInteger(sampleCount, "BENCH_SAMPLES", 100000);
positiveInteger(concurrency, "BENCH_CONCURRENCY", 32);
positiveInteger(operationsPerWorker, "BENCH_WRITES_PER_WORKER", 10000);
positiveInteger(nodeCount, "BENCH_NODE_COUNT", 1000000);
positiveInteger(playerCount, "BENCH_PLAYER_COUNT", 1000000);
if (nodeCount < concurrency || playerCount < concurrency) {
  throw new Error("Node/player fixture counts must be at least the write concurrency.");
}

function percentile(sorted, p) {
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
}

function summarize(name, durations, elapsedMs) {
  const sorted = [...durations].sort((a, b) => a - b);
  return {
    name,
    operations: sorted.length,
    elapsedMs: Number(elapsedMs.toFixed(2)),
    throughputPerSecond: Number((sorted.length / (elapsedMs / 1000)).toFixed(2)),
    latencyMs: {
      p50: Number(percentile(sorted, 0.50).toFixed(3)),
      p95: Number(percentile(sorted, 0.95).toFixed(3)),
      p99: Number(percentile(sorted, 0.99).toFixed(3)),
      max: Number(sorted.at(-1).toFixed(3)),
    },
  };
}

async function measureSequential(name, count, operation) {
  const durations = [];
  const started = performance.now();
  for (let index = 0; index < count; index += 1) {
    const before = performance.now();
    await operation(index);
    durations.push(performance.now() - before);
  }
  return summarize(name, durations, performance.now() - started);
}

async function main() {
  const database = await pool.query("SELECT current_database() AS name, version() AS version");
  const databaseName = String(database.rows[0]?.name ?? "");
  if (!/(?:_bench|-bench)$/i.test(databaseName)) {
    throw new Error(`Refusing to write benchmark fixtures to database "${databaseName}". Database name must end in _bench or -bench.`);
  }

  const migrationSql = await readFile(new URL("../packages/world-domain/migrations/0001_world_state.sql", import.meta.url), "utf8");
  await applyMigrations(pool, [{ id: "0001_world_state", sql: migrationSql }]);

  const repository = new PostgresWorldRepository(pool);
  const fixtureStarted = performance.now();
  await pool.query(
    `INSERT INTO world_resource_node (id, kind, remaining, version)
     SELECT $1 || '-node-' || value::text, 'tree', 20000, 1
       FROM generate_series(1, $2) AS value`,
    [prefix, nodeCount],
  );
  await pool.query(
    `INSERT INTO player_inventory (player_id, version)
     SELECT $1 || '-player-' || value::text, 0
       FROM generate_series(1, $2) AS value`,
    [prefix, playerCount],
  );
  await pool.query(
    `INSERT INTO player_inventory_item (player_id, item_id, quantity)
     SELECT $1 || '-player-' || value::text, item.item_id, 100
       FROM generate_series(1, $2) AS value
       CROSS JOIN (VALUES ('item.wood'), ('item.berries'), ('item.stone'), ('item.herbs')) AS item(item_id)`,
    [prefix, playerCount],
  );

  const targetId = `${prefix}-node-1`;
  const playerId = `${prefix}-player-1`;
  const node = await repository.readResourceNode(targetId);
  if (!node) throw new Error("Benchmark target node was not created.");

  // Warm the connection pool and PostgreSQL's statement/data caches before measuring.
  for (let index = 0; index < 100; index += 1) {
    await repository.readResourceNode(targetId);
    await repository.readGatherState(targetId, playerId);
  }

  const nodeRead = await measureSequential("readResourceNode", sampleCount, () =>
    repository.readResourceNode(targetId),
  );
  const gatherProjectionRead = await measureSequential("readGatherState", sampleCount, () =>
    repository.readGatherState(targetId, playerId),
  );

  const writeNodeIds = Array.from({ length: concurrency }, (_, index) => `${prefix}-node-${index + 1}`);
  const writePlayerIds = Array.from({ length: concurrency }, (_, index) => `${prefix}-player-${index + 1}`);
  const writeDurations = [];
  const writesStarted = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async (_, worker) => {
    for (let index = 0; index < operationsPerWorker; index += 1) {
      const before = performance.now();
      await gatherResource(repository, {
        playerId: writePlayerIds[worker],
        resourceKind: "wood",
        targetId: writeNodeIds[worker],
        expectedTargetVersion: index + 1,
        idempotencyKey: `${prefix}-write-${worker}-${index}`,
      });
      writeDurations.push(performance.now() - before);
    }
  }));
  const writesElapsed = performance.now() - writesStarted;

  const results = {
    benchmark: "idle-v2-world-repository",
    generatedAt: new Date().toISOString(),
    environment: {
      node: process.version,
      postgres: String(database.rows[0]?.version ?? "").split(" ")[0],
      database: databaseName,
      poolMax: 12,
      concurrency,
      nodeCount,
      playerCount,
      samplesPerRead: sampleCount,
      writesPerWorker: operationsPerWorker,
      fixtureSetupMs: Number((performance.now() - fixtureStarted).toFixed(2)),
      warmupOperations: 200,
    },
    measurements: [
      nodeRead,
      gatherProjectionRead,
      summarize("gatherResource (bounded read + atomic transaction + bounded result read)", writeDurations, writesElapsed),
    ],
    notes: [
      "Informational microbenchmark, not a production capacity guarantee.",
      "Run only against a dedicated disposable database ending in _bench or -bench.",
      "First run includes cold-process effects; compare repeated runs on the same hardware and PostgreSQL configuration.",
      "CI runner measurements are not production SLOs.",
    ],
  };
  process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
}

try {
  await main();
} finally {
  const escapedPrefix = prefix.replaceAll("%", "\\%");
  await pool.query("DELETE FROM world_idempotency_receipt WHERE idempotency_key LIKE $1", [`${escapedPrefix}%`]).catch(() => undefined);
  await pool.query("DELETE FROM player_inventory WHERE player_id LIKE $1", [`${escapedPrefix}%`]).catch(() => undefined);
  await pool.query("DELETE FROM world_resource_node WHERE id LIKE $1", [`${escapedPrefix}%`]).catch(() => undefined);
  await pool.end();
}
