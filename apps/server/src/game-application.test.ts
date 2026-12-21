import test from "node:test";
import assert from "node:assert/strict";
import { createGameApplication } from "./game-application.js";

test("published content exposes only interactions supported by the target object", () => {
  const app = createGameApplication();
  assert.deepEqual(app.discoverInteractions("node.oak-01").map((x) => x.id), ["interaction.gather-wood"]);
  assert.deepEqual(app.discoverInteractions("node.berry-01").map((x) => x.id), ["interaction.gather-berries"]);
  assert.deepEqual(app.discoverInteractions("missing"), []);
});

test("authoritative command changes world and inventory through the owning domain", () => {
  const app = createGameApplication();
  const [interaction] = app.discoverInteractions("node.oak-01");
  assert.ok(interaction);
  const result = app.executeInteraction(interaction.id, {
    playerId: "player-1", capabilityId: interaction.capabilityId, targetId: interaction.targetId,
    expectedWorldVersion: interaction.worldVersion, idempotencyKey: "request-001",
  });
  assert.equal(result.world.version, 2);
  assert.equal(result.world.nodes["node.oak-01"]?.remaining, 1);
  assert.equal(result.world.inventory["item.wood"], 1);
  assert.equal(result.replayed, false);
});

test("duplicate commands replay their receipt without granting duplicate resources", () => {
  const app = createGameApplication();
  const [interaction] = app.discoverInteractions("node.oak-01");
  assert.ok(interaction);
  const command = {
    playerId: "player-1", capabilityId: interaction.capabilityId, targetId: interaction.targetId,
    expectedWorldVersion: interaction.worldVersion, idempotencyKey: "request-duplicate",
  };
  const first = app.executeInteraction(interaction.id, command);
  const second = app.executeInteraction(interaction.id, command);
  assert.equal(first.world.inventory["item.wood"], 1);
  assert.equal(second.world.inventory["item.wood"], 1);
  assert.equal(second.replayed, true);
});

test("stale, forged and cross-capability requests are rejected", () => {
  const app = createGameApplication();
  const [interaction] = app.discoverInteractions("node.oak-01");
  assert.ok(interaction);
  assert.throws(() => app.executeInteraction(interaction.id, {
    playerId: "player-1", capabilityId: interaction.capabilityId, targetId: interaction.targetId,
    expectedWorldVersion: 0, idempotencyKey: "stale",
  }), /STALE_WORLD_VERSION/);
  assert.throws(() => app.executeInteraction("interaction.gather-berries", {
    playerId: "player-1", capabilityId: "world.gather-wood", targetId: "node.oak-01",
    expectedWorldVersion: 1, idempotencyKey: "forged",
  }), /CAPABILITY_MISMATCH/);
  assert.throws(() => app.executeInteraction(interaction.id, {
    playerId: "player-1", capabilityId: "world.gather-berries", targetId: "node.oak-01",
    expectedWorldVersion: 1, idempotencyKey: "wrong-target",
  }), /CAPABILITY_MISMATCH/);
});

test("a second capability is added by registration and content, not by changing Game Core", () => {
  const app = createGameApplication();
  const [interaction] = app.discoverInteractions("node.berry-01");
  assert.ok(interaction);
  const result = app.executeInteraction(interaction.id, {
    playerId: "player-1", capabilityId: interaction.capabilityId, targetId: interaction.targetId,
    expectedWorldVersion: interaction.worldVersion, idempotencyKey: "berries-001",
  });
  assert.equal(result.world.inventory["item.berries"], 1);
});

test("content compiler rejects unknown and incompatible capabilities", () => {
  const app = createGameApplication();
  const { compileContent } = awaitImportGuard();
  assert.throws(() => compileContent({
    schemaVersion: 1, contentVersion: "bad",
    interactions: [{ id: "bad", capabilityId: "world.unknown", capabilityVersion: 1, title: "Bad", targetKind: "tree" }],
  }, { get: () => undefined } as never), /Unregistered capability/);
});

function awaitImportGuard() {
  // Keep the test synchronous: compiler is a pure module and is imported by the application.
  return { compileContent: (source: Parameters<typeof import("../../../packages/game-content/src/compiler.js").compileContent>[0], registry: Parameters<typeof import("../../../packages/game-content/src/compiler.js").compileContent>[1]) => {
    const app = createGameApplication();
    void app;
    const fake = { get: registry.get };
    return importCompile(source, fake as never);
  }};
}
import { compileContent as importCompile } from "../../../packages/game-content/src/compiler.js";
