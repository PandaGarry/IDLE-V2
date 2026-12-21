import test from "node:test";
import assert from "node:assert/strict";
import { CapabilityRegistry } from "../../../packages/game-core/src/capability-registry.js";
import { compileContent } from "../../../packages/game-content/src/compiler.js";
import { createGameApplication } from "./game-application.js";
import { gatherResource, InMemoryWorldRepository, type WorldRepository, type WorldState } from "../../../packages/world-domain/src/world.js";

const actor = { playerId: "player-1" };

function createCompilerRegistry() {
  const registry = new CapabilityRegistry();
  registry.register<{ value: string }>({
    descriptor: {
      id: "world.test", version: 1, domain: "test", title: "Test capability",
      inputGuard: (value): value is { value: string } =>
        typeof value === "object" && value !== null && typeof (value as { value?: unknown }).value === "string",
      interaction: { id: "world.test.interaction", label: "Test" },
    },
    execute: async (input) => input.value,
  });
  return registry;
}

test("published content exposes only interactions supported by the target object", async () => {
  const app = createGameApplication();
  assert.deepEqual((await app.discoverInteractions("node.oak-01")).map((x) => x.id), ["interaction.gather-wood"]);
  assert.deepEqual((await app.discoverInteractions("node.berry-01")).map((x) => x.id), ["interaction.gather-berries"]);
  assert.deepEqual(await app.discoverInteractions("missing"), []);
});

test("gameplay interaction paths never request a full-world snapshot", async () => {
  const backing = new InMemoryWorldRepository({
    nodes: { "node.oak": { id: "node.oak", kind: "tree", remaining: 2, version: 1 } },
    inventories: {},
  });
  const boundedRepository: WorldRepository = {
    read: async () => { throw new Error("FULL_WORLD_SNAPSHOT_USED_ON_GAMEPLAY_PATH"); },
    readResourceNode: (targetId) => backing.readResourceNode(targetId),
    readGatherState: (targetId, playerId) => backing.readGatherState(targetId, playerId),
    getReceipt: (key) => backing.getReceipt(key),
    commitGather: (command) => backing.commitGather(command),
  };
  const app = createGameApplication({ repository: boundedRepository });
  const [interaction] = await app.discoverInteractions("node.oak");
  assert.ok(interaction);
  const result = await app.executeInteraction(interaction.id, actor, {
    targetId: interaction.targetId,
    expectedTargetVersion: interaction.targetVersion,
    idempotencyKey: "bounded-read",
  });
  assert.equal(result.current.node?.remaining, 1);
  assert.equal(result.current.inventory?.items["item.wood"], 1);
});

test("authoritative command changes world and the authenticated player's inventory", async () => {
  const app = createGameApplication();
  const [interaction] = await app.discoverInteractions("node.oak-01");
  assert.ok(interaction);
  const result = await app.executeInteraction(interaction.id, actor, {
    targetId: interaction.targetId, expectedTargetVersion: interaction.targetVersion, idempotencyKey: "request-001",
  });
  assert.equal(result.current.node?.version, 2);
  assert.equal(result.current.node?.remaining, 1);
  assert.equal(result.current.inventory?.items["item.wood"], 1);
  assert.equal(result.replayed, false);
});

test("duplicate commands replay their receipt without granting duplicate resources", async () => {
  const app = createGameApplication();
  const [interaction] = await app.discoverInteractions("node.oak-01");
  assert.ok(interaction);
  const command = { targetId: interaction.targetId, expectedTargetVersion: interaction.targetVersion, idempotencyKey: "same-key" };
  const first = await app.executeInteraction(interaction.id, actor, command);
  const second = await app.executeInteraction(interaction.id, actor, command);
  assert.equal(first.current.inventory?.items["item.wood"], 1);
  assert.equal(second.current.inventory?.items["item.wood"], 1);
  assert.equal(second.replayed, true);
});

test("idempotency keys are scoped to the authenticated player", async () => {
  const app = createGameApplication();
  const [firstInteraction] = await app.discoverInteractions("node.oak-01");
  assert.ok(firstInteraction);
  const first = await app.executeInteraction(firstInteraction.id, actor, {
    targetId: firstInteraction.targetId, expectedTargetVersion: firstInteraction.targetVersion, idempotencyKey: "shared-client-key",
  });
  const [secondInteraction] = await app.discoverInteractions("node.oak-01");
  assert.ok(secondInteraction);
  const second = await app.executeInteraction(secondInteraction.id, { playerId: "player-2" }, {
    targetId: secondInteraction.targetId, expectedTargetVersion: secondInteraction.targetVersion, idempotencyKey: "shared-client-key",
  });
  assert.equal(first.current.inventory?.items["item.wood"], 1);
  assert.equal(second.current.inventory?.items["item.wood"], 1);
});

test("stale, forged, unsupported and unauthenticated requests are rejected", async () => {
  const app = createGameApplication();
  const [interaction] = await app.discoverInteractions("node.oak-01");
  assert.ok(interaction);
  await assert.rejects(app.executeInteraction(interaction.id, actor, {
    targetId: interaction.targetId, expectedTargetVersion: 2, idempotencyKey: "stale",
  }), /STALE_TARGET_VERSION/);
  await assert.rejects(app.executeInteraction("interaction.not-published", actor, {
    targetId: interaction.targetId, expectedTargetVersion: 1, idempotencyKey: "forged",
  }), /INTERACTION_NOT_PUBLISHED/);
  await assert.rejects(app.executeInteraction("interaction.gather-berries", actor, {
    targetId: interaction.targetId, expectedTargetVersion: 1, idempotencyKey: "wrong-target",
  }), /TARGET_NOT_SUPPORTED/);
  await assert.rejects(app.executeInteraction(interaction.id, { playerId: "" }, {
    targetId: interaction.targetId, expectedTargetVersion: 1, idempotencyKey: "unauthenticated",
  }), /UNAUTHENTICATED/);
  await assert.rejects(app.executeInteraction(interaction.id, actor, {
    targetId: interaction.targetId,
    expectedTargetVersion: Number.MAX_SAFE_INTEGER + 1,
    idempotencyKey: "unsafe-version",
  }), /INVALID_COMMAND/);
});

test("a second capability is added by registration and content, not by changing Game Core", async () => {
  const app = createGameApplication();
  const [interaction] = await app.discoverInteractions("node.berry-01");
  assert.ok(interaction);
  const result = await app.executeInteraction(interaction.id, actor, {
    targetId: interaction.targetId, expectedTargetVersion: interaction.targetVersion, idempotencyKey: "berries-001",
  });
  assert.equal(result.current.inventory?.items["item.berries"], 1);
});

test("content compiler rejects unknown capabilities", () => {
  const registry = new CapabilityRegistry();
  assert.throws(() => compileContent({
    schemaVersion: 1, contentVersion: "bad",
    interactions: [{ id: "bad", capabilityId: "world.unknown", capabilityVersion: 1, title: "Bad", targetKind: "tree" }],
  }, registry), /UNREGISTERED_CAPABILITY/);
});


test("content compiler produces a canonical SHA-256 hash independent of source ordering", () => {
  const registry = createCompilerRegistry();
  const wood = {
    id: "interaction.gather-wood", capabilityId: "world.test", capabilityVersion: 1,
    title: "Gather wood", targetKind: "tree",
  };
  const berries = {
    id: "interaction.gather-berries", capabilityId: "world.test", capabilityVersion: 1,
    title: "Gather berries", targetKind: "berry-bush",
  };
  const first = compileContent({
    schemaVersion: 1, contentVersion: "proof-002", interactions: [wood, berries],
  }, registry);
  const reordered = compileContent({
    schemaVersion: 1, contentVersion: "proof-002", interactions: [berries, wood],
  }, registry);

  assert.match(first.contentHash, /^[a-f0-9]{64}$/);
  assert.equal(first.contentHash, reordered.contentHash);
  assert.deepEqual(first.interactions.map((item) => item.id), [
    "interaction.gather-berries", "interaction.gather-wood",
  ]);
  assert.ok(Object.isFrozen(first));
  assert.ok(Object.isFrozen(first.interactions));
});

test("content compiler rejects malformed, duplicate and incompatible definitions", () => {
  const registry = createCompilerRegistry();
  const valid = {
    id: "interaction.test", capabilityId: "world.test", capabilityVersion: 1,
    title: "Test", targetKind: "tree",
  };

  assert.throws(() => compileContent({
    schemaVersion: 1, contentVersion: "proof", unexpected: true, interactions: [valid],
  }, registry), /INVALID_CONTENT_SHAPE/);
  assert.throws(() => compileContent({
    schemaVersion: 1, contentVersion: "proof", interactions: [{ ...valid, id: "Invalid ID" }],
  }, registry), /INVALID_INTERACTION_ID/);
  assert.throws(() => compileContent({
    schemaVersion: 1, contentVersion: "proof", interactions: [valid, valid],
  }, registry), /DUPLICATE_INTERACTION_ID/);
  assert.throws(() => compileContent({
    schemaVersion: 1, contentVersion: "proof", interactions: [{ ...valid, capabilityVersion: 2 }],
  }, registry), /INCOMPATIBLE_CAPABILITY_VERSION/);
  assert.throws(() => compileContent({
    schemaVersion: 1, contentVersion: "proof", interactions: [{ ...valid, title: " " }],
  }, registry), /INVALID_INTERACTION_TITLE/);
});

test("idempotent replay returns the latest affected node and inventory, not stale receipt state", async () => {
  const app = createGameApplication();
  const [wood] = await app.discoverInteractions("node.oak-01");
  assert.ok(wood);
  const originalCommand = { targetId: wood.targetId, expectedTargetVersion: wood.targetVersion, idempotencyKey: "wood-once" };
  await app.executeInteraction(wood.id, actor, originalCommand);
  const [berries] = await app.discoverInteractions("node.berry-01");
  assert.ok(berries);
  await app.executeInteraction(berries.id, actor, {
    targetId: berries.targetId, expectedTargetVersion: berries.targetVersion, idempotencyKey: "berries-once",
  });
  const replay = await app.executeInteraction(wood.id, actor, originalCommand);
  assert.equal(replay.replayed, true);
  assert.equal(replay.current.node?.version, 2);
  const latestWorld = await app.readWorld();
  assert.equal(latestWorld.nodes["node.berry-01"]?.version, 2);
  assert.equal(replay.current.inventory?.items["item.wood"], 1);
  assert.equal(replay.current.inventory?.items["item.berries"], 1);
});

test("a concurrent identical commit is resolved from its receipt instead of reported as a conflict", async () => {
  const initial: WorldState = {
    nodes: { "node.oak-01": { id: "node.oak-01", kind: "tree", remaining: 2, version: 1 } },
    inventories: {},
  };
  const backing = new InMemoryWorldRepository(initial);
  const racingRepository: WorldRepository = {
    read: () => backing.read(),
    readResourceNode: (targetId) => backing.readResourceNode(targetId),
    readGatherState: (targetId, playerId) => backing.readGatherState(targetId, playerId),
    getReceipt: (key) => backing.getReceipt(key),
    commitGather: async (command) => {
      const committed = await backing.commitGather(command);
      return committed === "committed" ? "duplicate" : committed;
    },
  };
  const app = createGameApplication({ repository: racingRepository, initialState: initial });
  const [interaction] = await app.discoverInteractions("node.oak-01");
  assert.ok(interaction);
  const result = await app.executeInteraction(interaction.id, actor, {
    targetId: interaction.targetId, expectedTargetVersion: interaction.targetVersion, idempotencyKey: "racing-request",
  });
  assert.equal(result.replayed, true);
  assert.equal(result.current.node?.remaining, 1);
  assert.equal(result.current.inventory?.items["item.wood"], 1);
});

test("a committed receipt replays even after its world target is retired", async () => {
  const backing = new InMemoryWorldRepository({
    nodes: { "node.retirable": { id: "node.retirable", kind: "tree", remaining: 2, version: 1 } },
    inventories: {},
  });
  let targetAvailable = true;
  const repository: WorldRepository = {
    read: () => backing.read(),
    readResourceNode: async (targetId) =>
      targetAvailable ? backing.readResourceNode(targetId) : undefined,
    readGatherState: async (targetId, playerId) => {
      const projection = await backing.readGatherState(targetId, playerId);
      return targetAvailable ? projection : { ...projection, node: undefined };
    },
    getReceipt: (key) => backing.getReceipt(key),
    commitGather: (command) => backing.commitGather(command),
  };
  const app = createGameApplication({ repository });
  const [interaction] = await app.discoverInteractions("node.retirable");
  assert.ok(interaction);
  const command = {
    targetId: interaction.targetId,
    expectedTargetVersion: interaction.targetVersion,
    idempotencyKey: "retired-target-replay",
  };

  const first = await app.executeInteraction(interaction.id, actor, command);
  assert.equal(first.replayed, false);
  targetAvailable = false;

  const replay = await app.executeInteraction(interaction.id, actor, command);
  assert.equal(replay.replayed, true);
  assert.equal(replay.current.node, undefined);
  assert.equal(replay.current.inventory?.items["item.wood"], 1);
});

test("reusing an idempotency key for a different command is rejected", async () => {
  const app = createGameApplication();
  const [wood] = await app.discoverInteractions("node.oak-01");
  const [berries] = await app.discoverInteractions("node.berry-01");
  assert.ok(wood);
  assert.ok(berries);
  await app.executeInteraction(wood.id, actor, {
    targetId: wood.targetId, expectedTargetVersion: wood.targetVersion, idempotencyKey: "reused-key",
  });
  await assert.rejects(app.executeInteraction(berries.id, actor, {
    targetId: berries.targetId, expectedTargetVersion: berries.targetVersion, idempotencyKey: "reused-key",
  }), /IDEMPOTENCY_KEY_REUSED/);
});

test("counter exhaustion and unsafe client versions never partially mutate world state", async () => {
  const maximum = Number.MAX_SAFE_INTEGER;
  const scenarios = [
    {
      name: "resource version",
      initial: {
        nodes: { "node.counter": { id: "node.counter", kind: "tree" as const, remaining: 2, version: maximum } },
        inventories: {},
      },
      expectedVersion: maximum,
      error: /WORLD_VERSION_EXHAUSTED/,
    },
    {
      name: "inventory version",
      initial: {
        nodes: { "node.counter": { id: "node.counter", kind: "tree" as const, remaining: 2, version: 1 } },
        inventories: { "player-counter": { version: maximum, items: {} } },
      },
      expectedVersion: 1,
      error: /INVENTORY_VERSION_EXHAUSTED/,
    },
    {
      name: "inventory item quantity",
      initial: {
        nodes: { "node.counter": { id: "node.counter", kind: "tree" as const, remaining: 2, version: 1 } },
        inventories: { "player-counter": { version: 0, items: { "item.wood": maximum } } },
      },
      expectedVersion: 1,
      error: /INVENTORY_QUANTITY_EXHAUSTED/,
    },
  ] as const;

  for (const scenario of scenarios) {
    const repository = new InMemoryWorldRepository(scenario.initial);
    const before = await repository.read();
    await assert.rejects(gatherResource(repository, {
      playerId: "player-counter",
      resourceKind: "wood",
      targetId: "node.counter",
      expectedTargetVersion: scenario.expectedVersion,
      idempotencyKey: `counter-${scenario.name.replaceAll(" ", "-")}`,
    }), scenario.error);
    assert.deepEqual(await repository.read(), before);
  }

  const safeRepository = new InMemoryWorldRepository({
    nodes: { "node.safe": { id: "node.safe", kind: "tree", remaining: 1, version: 1 } },
    inventories: {},
  });
  await assert.rejects(gatherResource(safeRepository, {
    playerId: "player-counter",
    resourceKind: "wood",
    targetId: "node.safe",
    expectedTargetVersion: maximum + 1,
    idempotencyKey: "unsafe-version",
  }), /Invalid expected target version/);
});

test("repository rejects invalid persisted world state at construction", () => {
  const invalid = {
    nodes: { "node.bad": { id: "node.other", kind: "tree", remaining: -1, version: 0 } },
    inventories: {},
  } as unknown as WorldState;
  assert.throws(() => new InMemoryWorldRepository(invalid), /INVALID_WORLD_NODE/);
});
