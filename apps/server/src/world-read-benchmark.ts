import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { applyMigrations } from "../../../packages/world-domain/src/migrations.js";
import { PostgresWorldRepository } from "../../../packages/world-domain/src/postgres-world-repository.js";
import { gatherResource } from "../../../packages/world-domain/src/world.js";

const connectionString = process.env.BENCH_DATABASE_URL;
if (!connectionString) throw new Error("BENCH_DATABASE_URL_REQUIRED: use a dedicated disposable benchmark database.");

const NODE_COUNT = Number(process.env.BENCH_NODE_COUNT ?? 5_000);
const PLAYER_COUNT = Number(process.env.BENCH_PLAYER_COUNT ?? 500);
const ITEMS_PER_PLAYER = Number(process.env.BENCH_ITEMS_PER_PLAYER ?? 20);
const TARGETED_SAMPLES = Number(process.env.BENCH_READ_SAMPLES ?? 250);
const FULL_SNAPSHOT_SAMPLES = Number(process.env.BENCH_SNAPSHOT_SAMPLES ?? 10);
const WRITE_CONCURRENCY = Number(process.env.BENCH_WRITE_CONCURRENCY ?? 8);
const WRITES_PER_WORKER = Number(process.env.BENCH_WRITES_PER_WORKER ?? 100);

function validatePositiveInteger(value: number, name: string, maximum: number): void {
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new Error(`INVALID_BENCHMARK_SETTING:${name}`);
  }
}

for (const [name, value, maximum] of [
  ["NODE_COUNT", NODE_COUNT, 100_000],
  ["PLAYER_COUNT", PLAYER_COUNT, 100_000],
  ["ITEMS_PER_PLAYER", ITEMS_PER_PLAYER, 100],
  ["TARGETED_SAMPLES", TARGETED_SAMPLES, 100_000],
  ["FULL_SNAPSHOT_SAMPLES", FULL_SNAPSHOT_SAMPLES, 1_000],
  ["WRITE_CONCURRENCY", WRITE_CONCURRENCY, 32],
  ["WRITES_PER_WORKER", WRITES_PER_WORKER, 10_000],
] as const) validatePositiveInteger(value, name, maximum);

if (NODE_COUNT < WRITE_CONCURRENCY * 2 + 1 || PLAYER_COUNT < WRITE_CONCURRENCY) {
  throw new Error("BENCHMARK_FIXTURE_TOO_SMALL_FOR_CONTENTION_WORKLOADS");
}

function percentile(sorted: readonly number[], ratio: number): number {
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1)] ?? 0;
}

function summarize(name: string, samples: readonly number[], elapsedMs: number) {
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    name,
    operations: samples.length,
    elapsedMs: Number(elapsedMs.toFixed(2)),
    throughputPerSecond: Number((samples.length / (elapsedMs / 1_000)).toFixed(2)),
    latencyMs: {
      p50: Number(percentile(sorted, 0.50).toFixed(3)),
      p95: Number(percentile(sorted, 0.95).toFixed(3)),
      p99: Number(percentile(sorted, 0.99).toFixed(3)),
      max: Number((sorted.at(-1) ?? 0).toFixed(3)),
    },
  };
}

async function measure(
  name: string,
  count: number,
  operation: (index: number) => Promise<unknown>,
) {
  const samples: number[] = [];
  const startedAt = performance.now();
  for (let index = 0; index < count; index += 1) {
    const operationStartedAt = performance.now();
    await operation(index);
    samples.push(performance.now() - operationStartedAt);
  }
  return summarize(name, samples, performance.now() - startedAt);
}

const prefix = `bench_${randomUUID().replaceAll("-", "")}`;
const pool = new Pool({ connectionString, max: 12, application_name: "idle-v2-world-repository-benchmark" });
let fixtureSetupStarted = false;

async function cleanup(): Promise<void> {
  if (!fixtureSetupStarted) return;
  await pool.query("DELETE FROM world_idempotency_receipt WHERE left(idempotency_key, length($1)) = $1", [prefix]);
  await pool.query("DELETE FROM player_inventory WHERE left(player_id, length($1)) = $1", [prefix]);
  await pool.query("DELETE FROM world_resource_node WHERE left(id, length($1)) = $1", [prefix]);
  const leftovers = await pool.query(`
    SELECT
      (SELECT count(*)::int FROM world_resource_node WHERE left(id, length($1)) = $1) AS nodes,
      (SELECT count(*)::int FROM player_inventory WHERE left(player_id, length($1)) = $1) AS inventories,
      (SELECT count(*)::int FROM world_idempotency_receipt WHERE left(idempotency_key, length($1)) = $1) AS receipts
  `, [prefix]);
  if (Object.values(leftovers.rows[0] as Record<string, number>).some((count) => count !== 0)) {
    throw new Error("BENCHMARK_FIXTURE_CLEANUP_FAILED");
  }
}

try {
  const database = await pool.query("SELECT current_database() AS name, version() AS version");
  const databaseName = String(database.rows[0]?.name ?? "");
  if (!/(?:_bench|-bench)$/i.test(databaseName)) {
    throw new Error(`REFUSING_NON_BENCHMARK_DATABASE:${databaseName}`);
  }

  const migration = readFileSync(
    new URL("../../../../packages/world-domain/migrations/0001_world_state.sql", import.meta.url),
    "utf8",
  );
  await applyMigrations(pool, [{ id: "0001_world_state", sql: migration }]);

  const existing = await pool.query(`
    SELECT
      (SELECT count(*)::int FROM world_resource_node) AS nodes,
      (SELECT count(*)::int FROM player_inventory) AS inventories,
      (SELECT count(*)::int FROM player_inventory_item) AS items,
      (SELECT count(*)::int FROM world_idempotency_receipt) AS receipts
  `);
  const counts = existing.rows[0] as Record<string, number>;
  if (Object.values(counts).some((count) => count !== 0)) {
    throw new Error("BENCHMARK_DATABASE_NOT_EMPTY: use a fresh dedicated database; no existing rows were changed.");
  }

  fixtureSetupStarted = true;
  const fixtureStartedAt = performance.now();
  await pool.query(
    `INSERT INTO world_resource_node (id, kind, remaining, version)
     SELECT $1 || '-node-' || value::text,
            CASE WHEN value % 2 = 0 THEN 'tree' ELSE 'berry-bush' END,
            20000, 1
       FROM generate_series(1, $2) AS series(value)`,
    [prefix, NODE_COUNT],
  );
  await pool.query(
    `INSERT INTO player_inventory (player_id, version)
     SELECT $1 || '-player-' || value::text, 0
       FROM generate_series(1, $2) AS series(value)`,
    [prefix, PLAYER_COUNT],
  );
  await pool.query(
    `INSERT INTO player_inventory_item (player_id, item_id, quantity)
     SELECT $1 || '-player-' || player, 'item-' || item, player + item
       FROM generate_series(1, $2) AS players(player)
       CROSS JOIN generate_series(1, $3) AS items(item)`,
    [prefix, PLAYER_COUNT, ITEMS_PER_PLAYER],
  );
  const fixtureSetupMs = performance.now() - fixtureStartedAt;

  const repository = new PostgresWorldRepository(pool);
  const targetNodeId = `${prefix}-node-1`;
  const targetPlayerId = `${prefix}-player-1`;

  // Warm the pool and query paths before collecting measurements.
  await repository.read();
  await repository.readResourceNode(targetNodeId);
  await repository.readGatherState(targetNodeId, targetPlayerId);

  const fullSnapshot = await measure("fullWorldSnapshot_diagnostic_only", FULL_SNAPSHOT_SAMPLES, () =>
    repository.read(),
  );
  const targetedNode = await measure("readResourceNode", TARGETED_SAMPLES, (index) =>
    repository.readResourceNode(`${prefix}-node-${(index % NODE_COUNT) + 1}`),
  );
  const playerProjection = await measure("readGatherState", TARGETED_SAMPLES, (index) =>
    repository.readGatherState(
      `${prefix}-node-${(index % NODE_COUNT) + 1}`,
      `${prefix}-player-${(index % PLAYER_COUNT) + 1}`,
    ),
  );

  const writeSamples: number[] = [];
  const writeStartedAt = performance.now();
  await Promise.all(Array.from({ length: WRITE_CONCURRENCY }, async (_, worker) => {
    const playerId = `${prefix}-player-${worker + 1}`;
    const targetId = `${prefix}-node-${worker + 1}`;
    const targetNode = await repository.readResourceNode(targetId);
    if (!targetNode) throw new Error(`BENCHMARK_TARGET_NODE_MISSING:${targetId}`);
    const resourceKind = targetNode.kind === "tree" ? "wood" : "berries";
    for (let index = 0; index < WRITES_PER_WORKER; index += 1) {
      const operationStartedAt = performance.now();
      await gatherResource(repository, {
        playerId,
        resourceKind,
        targetId,
        expectedTargetVersion: index + 1,
        idempotencyKey: `${prefix}-write-${worker}-${index}`,
      });
      writeSamples.push(performance.now() - operationStartedAt);
    }
  }));
  const writeTransaction = summarize(
    "gatherResource_bounded_reads_plus_atomic_transaction",
    writeSamples,
    performance.now() - writeStartedAt,
  );

  const sharedNodeNumber = WRITE_CONCURRENCY + 1;
  const sharedNodeId = `${prefix}-node-${sharedNodeNumber}`;
  const sharedNode = await repository.readResourceNode(sharedNodeId);
  if (!sharedNode) throw new Error(`BENCHMARK_TARGET_NODE_MISSING:${sharedNodeId}`);
  const sharedNodeResourceKind = sharedNode.kind === "tree" ? "wood" : "berries";
  const sameNodeSamples: number[] = [];
  let sameNodeAttempts = 0;
  let maxAttemptsPerOperation = 0;
  const sameNodeStartedAt = performance.now();
  await Promise.all(Array.from({ length: WRITE_CONCURRENCY }, async (_, worker) => {
    const playerId = `${prefix}-player-${worker + 1}`;
    for (let index = 0; index < WRITES_PER_WORKER; index += 1) {
      const operationStartedAt = performance.now();
      let committed = false;
      let attempts = 0;
      while (!committed) {
        attempts += 1;
        if (attempts > 1_000) throw new Error("BENCHMARK_SAME_NODE_RETRY_LIMIT");
        const currentNode = await repository.readResourceNode(sharedNodeId);
        if (!currentNode) throw new Error(`BENCHMARK_TARGET_NODE_MISSING:${sharedNodeId}`);
        try {
          const result = await gatherResource(repository, {
            playerId,
            resourceKind: sharedNodeResourceKind,
            targetId: sharedNodeId,
            expectedTargetVersion: currentNode.version,
            idempotencyKey: `${prefix}-same-node-${worker}-${index}`,
          });
          if (result.replayed) throw new Error("UNEXPECTED_BENCHMARK_REPLAY");
          committed = true;
        } catch (error) {
          if (error instanceof Error &&
              (error.message === "STALE_TARGET_VERSION" || error.message === "WORLD_CONFLICT")) {
            continue;
          }
          throw error;
        }
      }
      sameNodeAttempts += attempts;
      maxAttemptsPerOperation = Math.max(maxAttemptsPerOperation, attempts);
      sameNodeSamples.push(performance.now() - operationStartedAt);
    }
  }));
  const sameNodeContention = {
    ...summarize(
      "gatherResource_same_node_optimistic_concurrency",
      sameNodeSamples,
      performance.now() - sameNodeStartedAt,
    ),
    contention: {
      successfulOperations: sameNodeSamples.length,
      totalAttempts: sameNodeAttempts,
      conflictRetries: sameNodeAttempts - sameNodeSamples.length,
      averageAttemptsPerSuccess: Number((sameNodeAttempts / sameNodeSamples.length).toFixed(2)),
      maxAttemptsPerOperation,
    },
  };

  const sameNodeBackoffSamples: number[] = [];
  let sameNodeBackoffAttempts = 0;
  let sameNodeBackoffMaxAttempts = 0;
  const sameNodeBackoffStartedAt = performance.now();
  await Promise.all(Array.from({ length: WRITE_CONCURRENCY }, async (_, worker) => {
    const playerId = `${prefix}-player-${worker + 1}`;
    for (let index = 0; index < WRITES_PER_WORKER; index += 1) {
      const operationStartedAt = performance.now();
      let committed = false;
      let attempts = 0;
      while (!committed) {
        attempts += 1;
        if (attempts > 1_000) throw new Error("BENCHMARK_SAME_NODE_BACKOFF_RETRY_LIMIT");
        const currentNode = await repository.readResourceNode(sharedNodeId);
        if (!currentNode) throw new Error(`BENCHMARK_TARGET_NODE_MISSING:${sharedNodeId}`);
        try {
          const result = await gatherResource(repository, {
            playerId,
            resourceKind: sharedNodeResourceKind,
            targetId: sharedNodeId,
            expectedTargetVersion: currentNode.version,
            idempotencyKey: `${prefix}-same-node-backoff-${worker}-${index}`,
          });
          if (result.replayed) throw new Error("UNEXPECTED_BENCHMARK_REPLAY");
          committed = true;
        } catch (error) {
          if (error instanceof Error &&
              (error.message === "STALE_TARGET_VERSION" || error.message === "WORLD_CONFLICT")) {
            const backoffMs = Math.min(20, 2 ** Math.min(attempts, 5)) + (worker % 3);
            await new Promise<void>((resolve) => setTimeout(resolve, backoffMs));
            continue;
          }
          throw error;
        }
      }
      sameNodeBackoffAttempts += attempts;
      sameNodeBackoffMaxAttempts = Math.max(sameNodeBackoffMaxAttempts, attempts);
      sameNodeBackoffSamples.push(performance.now() - operationStartedAt);
    }
  }));
  const sameNodeContentionWithBackoff = {
    ...summarize(
      "gatherResource_same_node_optimistic_concurrency_with_backoff",
      sameNodeBackoffSamples,
      performance.now() - sameNodeBackoffStartedAt,
    ),
    contention: {
      successfulOperations: sameNodeBackoffSamples.length,
      totalAttempts: sameNodeBackoffAttempts,
      conflictRetries: sameNodeBackoffAttempts - sameNodeBackoffSamples.length,
      averageAttemptsPerSuccess: Number((sameNodeBackoffAttempts / sameNodeBackoffSamples.length).toFixed(2)),
      maxAttemptsPerOperation: sameNodeBackoffMaxAttempts,
      retryBackoff: "exponential 2–20ms plus worker jitter 0–2ms",
    },
  };

  const sharedInventoryPlayer = `${prefix}-shared-inventory-player`;
  await pool.query(
    "INSERT INTO player_inventory (player_id, version) VALUES ($1, 0)",
    [sharedInventoryPlayer],
  );
  const sharedInventorySamples: number[] = [];
  const sharedInventoryStartedAt = performance.now();
  await Promise.all(Array.from({ length: WRITE_CONCURRENCY }, async (_, worker) => {
    const targetId = `${prefix}-node-${WRITE_CONCURRENCY + 2 + worker}`;
    const targetNode = await repository.readResourceNode(targetId);
    if (!targetNode) throw new Error(`BENCHMARK_TARGET_NODE_MISSING:${targetId}`);
    const resourceKind = targetNode.kind === "tree" ? "wood" : "berries";
    for (let index = 0; index < WRITES_PER_WORKER; index += 1) {
      const operationStartedAt = performance.now();
      const result = await gatherResource(repository, {
        playerId: sharedInventoryPlayer,
        resourceKind,
        targetId,
        expectedTargetVersion: index + 1,
        idempotencyKey: `${prefix}-shared-inventory-${worker}-${index}`,
      });
      if (result.replayed) throw new Error("UNEXPECTED_BENCHMARK_REPLAY");
      sharedInventorySamples.push(performance.now() - operationStartedAt);
    }
  }));
  const sharedInventoryContention = summarize(
    "gatherResource_shared_inventory_aggregate_contention",
    sharedInventorySamples,
    performance.now() - sharedInventoryStartedAt,
  );

  const report = {
    benchmark: "idle-v2-world-repository-v1",
    generatedAt: new Date().toISOString(),
    environment: {
      node: process.version,
      postgres: String(database.rows[0]?.version ?? "unknown"),
      database: databaseName,
      poolMax: 12,
      fixture: {
        resourceNodes: NODE_COUNT,
        playerInventories: PLAYER_COUNT,
        inventoryItems: PLAYER_COUNT * ITEMS_PER_PLAYER,
        fixtureSetupMs: Number(fixtureSetupMs.toFixed(2)),
      },
      readSamples: TARGETED_SAMPLES,
      fullSnapshotSamples: FULL_SNAPSHOT_SAMPLES,
      writeConcurrency: WRITE_CONCURRENCY,
      writesPerWorker: WRITES_PER_WORKER,
    },
    measurements: [fullSnapshot, targetedNode, playerProjection, writeTransaction, sameNodeContention, sameNodeContentionWithBackoff, sharedInventoryContention],
    notes: [
      "Informational microbenchmark, not a production capacity guarantee or SLO.",
      "Requires a fresh dedicated database whose name ends in _bench or -bench.",
      "Refuses to run if any game-state table already contains rows and never truncates existing data.",
      "Repeat on identical hardware and PostgreSQL configuration; do not treat shared CI runner numbers as production capacity.",
    ],
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  try {
    await cleanup();
  } finally {
    await pool.end();
  }
}
