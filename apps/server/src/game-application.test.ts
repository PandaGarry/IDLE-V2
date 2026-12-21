import test from "node:test";
import assert from "node:assert/strict";
import { CapabilityRegistry } from "../../../packages/game-core/src/capability-registry.js";
import { compileContent } from "../../../packages/game-content/src/compiler.js";
import { createGameApplication } from "./game-application.js";
import { InMemoryWorldRepository, type WorldRepository, type WorldState } from "../../../packages/world-domain/src/world.js";

const actor = { playerId: "player-1" };

test("published content exposes only interactions supported by the target object", () => {
  const app = createGameApplication();
  assert.deepEqual(app.discoverInteractions("node.oak-01").map((x) => x.id), ["interaction.gather-wood"]);
  assert.deepEqual(app.discoverInteractions("node.berry-01").map((x) => x.id), ["interaction.gather-berries"]);
  assert.deepEqual(app.discoverInteractions("missing"), []);
});

test("authoritative command changes world and the authenticated player's inventory", () => {
  const app = createGameApplication();
  const [interaction] = app.discoverInteractions("node.oak-01");
  assert.ok(interaction);
  const result = app.executeInteraction(interaction.id, actor, {
    targetId: interaction.targetId, expectedTargetVersion: interaction.targetVersion, idempotencyKey: "request-001",
  });
  assert.equal(result.world.nodes["node.oak-01"]?.version, 2);
  assert.equal(result.world.nodes["node.oak-01"]?.remaining, 1);
  assert.equal(result.world.inventories["player-1"]?.items["item.wood"], 1);
  assert.equal(result.replayed, false);
});

test("duplicate commands replay their receipt without granting duplicate resources", () => {
  const app = createGameApplication();
  const [interaction] = app.discoverInteractions("node.oak-01");
  assert.ok(interaction);
  const command = { targetId: interaction.targetId, expectedTargetVersion: interaction.targetVersion, idempotencyKey: "same-key" };
  const first = app.executeInteraction(interaction.id, actor, command);
  const second = app.executeInteraction(interaction.id, actor, command);
  assert.equal(first.world.inventories["player-1"]?.items["item.wood"], 1);
  assert.equal(second.world.inventories["player-1"]?.items["item.wood"], 1);
  assert.equal(second.replayed, true);
});

test("idempotency keys are scoped to the authenticated player", () => {
  const app = createGameApplication();
  const [firstInteraction] = app.discoverInteractions("node.oak-01");
  assert.ok(firstInteraction);
  app.executeInteraction(firstInteraction.id, actor, {
    targetId: firstInteraction.targetId, expectedTargetVersion: firstInteraction.targetVersion, idempotencyKey: "shared-client-key",
  });
  const [secondInteraction] = app.discoverInteractions("node.oak-01");
  assert.ok(secondInteraction);
  const second = app.executeInteraction(secondInteraction.id, { playerId: "player-2" }, {
    targetId: secondInteraction.targetId, expectedTargetVersion: secondInteraction.targetVersion, idempotencyKey: "shared-client-key",
  });
  assert.equal(second.world.inventories["player-1"]?.items["item.wood"], 1);
  assert.equal(second.world.inventories["player-2"]?.items["item.wood"], 1);
});

test("stale, forged, unsupported and unauthenticated requests are rejected", () => {
  const app = createGameApplication();
  const [interaction] = app.discoverInteractions("node.oak-01");
  assert.ok(interaction);
  assert.throws(() => app.executeInteraction(interaction.id, actor, {
    targetId: interaction.targetId, expectedTargetVersion: 2, idempotencyKey: "stale",
  }), /STALE_TARGET_VERSION/);
  assert.throws(() => app.executeInteraction("interaction.not-published", actor, {
    targetId: interaction.targetId, expectedTargetVersion: 1, idempotencyKey: "forged",
  }), /INTERACTION_NOT_PUBLISHED/);
  assert.throws(() => app.executeInteraction("interaction.gather-berries", actor, {
    targetId: interaction.targetId, expectedTargetVersion: 1, idempotencyKey: "wrong-target",
  }), /TARGET_NOT_SUPPORTED/);
  assert.throws(() => app.executeInteraction(interaction.id, { playerId: "" }, {
    targetId: interaction.targetId, expectedTargetVersion: 1, idempotencyKey: "unauthenticated",
  }), /UNAUTHENTICATED/);
});

test("a second capability is added by registration and content, not by changing Game Core", () => {
  const app = createGameApplication();
  const [interaction] = app.discoverInteractions("node.berry-01");
  assert.ok(interaction);
  const result = app.executeInteraction(interaction.id, actor, {
    targetId: interaction.targetId, expectedTargetVersion: interaction.targetVersion, idempotencyKey: "berries-001",
  });
  assert.equal(result.world.inventories["player-1"]?.items["item.berries"], 1);
});

test("content compiler rejects unknown capabilities", () => {
  const registry = new CapabilityRegistry();
  assert.throws(() => compileContent({
    schemaVersion: 1, contentVersion: "bad",
    interactions: [{ id: "bad", capabilityId: "world.unknown", capabilityVersion: 1, title: "Bad", targetKind: "tree" }],
  }, registry), /Unregistered capability/);
});


test("idempotent replay returns the latest world snapshot, not the historical receipt snapshot", () => {
  const app = createGameApplication();
  const [wood] = app.discoverInteractions("node.oak-01");
  assert.ok(wood);
  const originalCommand = {
    targetId: wood.targetId,
    expectedTargetVersion: wood.targetVersion,
    idempotencyKey: "wood-once",
  };
  app.executeInteraction(wood.id, actor, originalCommand);

  const [berries] = app.discoverInteractions("node.berry-01");
  assert.ok(berries);
  app.executeInteraction(berries.id, actor, {
    targetId: berries.targetId,
    expectedTargetVersion: berries.targetVersion,
    idempotencyKey: "berries-once",
  });

  const replay = app.executeInteraction(wood.id, actor, originalCommand);
  assert.equal(replay.replayed, true);
  assert.equal(replay.world.nodes["node.oak-01"]?.version, 2);
  assert.equal(replay.world.nodes["node.berry-01"]?.version, 2);
  assert.equal(replay.world.inventories["player-1"]?.items["item.wood"], 1);
  assert.equal(replay.world.inventories["player-1"]?.items["item.berries"], 1);
});

test("a concurrent identical commit is resolved from its receipt instead of reported as a conflict", () => {
  const initial: WorldState = {
    nodes: { "node.oak-01": { id: "node.oak-01", kind: "tree", remaining: 2, version: 1 } },
    inventories: {},
  };
  const backing = new InMemoryWorldRepository(initial);
  const racingRepository: WorldRepository = {
    read: () => backing.read(),
    getReceipt: (key) => backing.getReceipt(key),
    commitGather: (command) => {
      const committed = backing.commitGather(command);
      return committed === "committed" ? "duplicate" : committed;
    },
  };
  const app = createGameApplication({ repository: racingRepository, initialState: initial });
  const [interaction] = app.discoverInteractions("node.oak-01");
  assert.ok(interaction);
  const result = app.executeInteraction(interaction.id, actor, {
    targetId: interaction.targetId,
    expectedTargetVersion: interaction.targetVersion,
    idempotencyKey: "racing-request",
  });
  assert.equal(result.replayed, true);
  assert.equal(result.world.nodes["node.oak-01"]?.remaining, 1);
  assert.equal(result.world.inventories["player-1"]?.items["item.wood"], 1);
});


test("reusing an idempotency key for a different command is rejected", () => {
  const app = createGameApplication();
  const [wood] = app.discoverInteractions("node.oak-01");
  const [berries] = app.discoverInteractions("node.berry-01");
  assert.ok(wood);
  assert.ok(berries);
  app.executeInteraction(wood.id, actor, {
    targetId: wood.targetId,
    expectedTargetVersion: wood.targetVersion,
    idempotencyKey: "reused-key",
  });
  assert.throws(() => app.executeInteraction(berries.id, actor, {
    targetId: berries.targetId,
    expectedTargetVersion: berries.targetVersion,
    idempotencyKey: "reused-key",
  }), /IDEMPOTENCY_KEY_REUSED/);
});

test("repository rejects invalid persisted world state at construction", () => {
  const invalid = {
    nodes: { "node.bad": { id: "node.other", kind: "tree", remaining: -1, version: 0 } },
    inventories: {},
  } as unknown as WorldState;
  assert.throws(() => new InMemoryWorldRepository(invalid), /INVALID_WORLD_NODE/);
});
