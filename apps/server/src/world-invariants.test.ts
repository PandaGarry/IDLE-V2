import test from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import {
  assertValidWorldState,
  gatherResource,
  InMemoryWorldRepository,
  type GatherCommand,
  type WorldState,
} from "../../../packages/world-domain/src/world.js";

const initialWorld: WorldState = Object.freeze({
  nodes: Object.freeze({
    "node.oak-a": Object.freeze({ id: "node.oak-a", kind: "tree" as const, remaining: 7, version: 1 }),
    "node.oak-b": Object.freeze({ id: "node.oak-b", kind: "tree" as const, remaining: 4, version: 1 }),
    "node.berry-a": Object.freeze({ id: "node.berry-a", kind: "berry-bush" as const, remaining: 5, version: 1 }),
  }),
  inventories: Object.freeze({}),
});

const nodeIds = ["node.oak-a", "node.oak-b", "node.berry-a"] as const;
const playerIds = ["player-a", "player-b", "player-c", "player-d"] as const;
const initialResourceTotal = Object.values(initialWorld.nodes).reduce((sum, node) => sum + node.remaining, 0);

type GeneratedOperation = Readonly<{
  targetIndex: number;
  playerIndex: number;
  keyIndex: number;
}>;

test("generated gather sequences preserve conservation, versions and idempotency invariants", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(
        fc.record({
          targetIndex: fc.integer({ min: 0, max: nodeIds.length - 1 }),
          playerIndex: fc.integer({ min: 0, max: playerIds.length - 1 }),
          keyIndex: fc.integer({ min: 0, max: 11 }),
        }),
        { minLength: 0, maxLength: 100 },
      ),
      async (operations: GeneratedOperation[]) => {
        const repository = new InMemoryWorldRepository(initialWorld);
        const firstUseByKey = new Map<string, string>();
        const successfulGathersByNode = new Map<string, number>();
        const successfulGathersByPlayer = new Map<string, number>();

        for (const operation of operations) {
          const before = await repository.read();
          const targetId = nodeIds[operation.targetIndex]!;
          const playerId = playerIds[operation.playerIndex]!;
          const node = before.nodes[targetId]!;
          const resourceKind = node.kind === "tree" ? "wood" : "berries";
          const idempotencyKey = `generated-key-${operation.keyIndex}`;
          const identity = JSON.stringify([playerId, targetId, resourceKind]);
          const command: GatherCommand = {
            playerId,
            resourceKind,
            targetId,
            expectedTargetVersion: node.version,
            idempotencyKey,
          };
          const previousIdentity = firstUseByKey.get(idempotencyKey);

          if (previousIdentity && previousIdentity !== identity) {
            await assert.rejects(gatherResource(repository, command), /IDEMPOTENCY_KEY_REUSED/);
            assert.deepEqual(await repository.read(), before);
          } else if (previousIdentity === identity) {
            const replay = await gatherResource(repository, command);
            assert.equal(replay.replayed, true);
            assert.deepEqual(await repository.read(), before);
          } else if (node.remaining === 0) {
            await assert.rejects(gatherResource(repository, command), /RESOURCE_UNAVAILABLE/);
            assert.deepEqual(await repository.read(), before);
          } else {
            const result = await gatherResource(repository, command);
            assert.equal(result.replayed, false);
            firstUseByKey.set(idempotencyKey, identity);
            successfulGathersByNode.set(targetId, (successfulGathersByNode.get(targetId) ?? 0) + 1);
            successfulGathersByPlayer.set(playerId, (successfulGathersByPlayer.get(playerId) ?? 0) + 1);
          }

          const after = await repository.read();
          assertValidWorldState(after);
          const remainingResources = Object.values(after.nodes).reduce((sum, resource) => sum + resource.remaining, 0);
          const inventoryItems = Object.values(after.inventories).reduce(
            (sum, inventory) => sum + Object.values(inventory.items).reduce((items, amount) => items + amount, 0),
            0,
          );
          assert.equal(remainingResources + inventoryItems, initialResourceTotal);

          for (const id of nodeIds) {
            assert.equal(
              after.nodes[id]?.version,
              1 + (successfulGathersByNode.get(id) ?? 0),
            );
          }
          for (const id of playerIds) {
            const expectedVersion = successfulGathersByPlayer.get(id) ?? 0;
            const inventory = after.inventories[id];
            if (expectedVersion === 0) {
              assert.equal(inventory, undefined);
            } else {
              assert.equal(inventory?.version, expectedVersion);
              const itemTotal = Object.values(inventory?.items ?? {}).reduce((sum, amount) => sum + amount, 0);
              assert.equal(itemTotal, expectedVersion);
            }
          }
        }
      },
    ),
    { numRuns: 100, seed: 20261221 },
  );
});
