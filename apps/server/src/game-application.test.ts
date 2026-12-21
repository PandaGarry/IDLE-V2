import test from "node:test";
import assert from "node:assert/strict";
import { CapabilityRegistry } from "../../../packages/game-core/src/capability-registry.js";
import { compileContent } from "../../../packages/game-content/src/compiler.js";
import { createGameApplication } from "./game-application.js";

const actor = { playerId: "player-1" };

test("published content exposes only interactions supported by the target object", () => {
  const app = createGameApplication();
  assert.deepEqual(app.discoverInteractions("node.oak-01").map((x) => x.id), ["interaction.gather-wood"]);
  assert.deepEqual(app.discoverInteractions("node.berry-01").map((x) => x.id), ["interaction.gather-berries"]);
  assert.deepEqual(app.discoverInteractions("missing"), []);
});

test("authoritative command changes world and inventory through the registered capability", () => {
  const app = createGameApplication();
  const [interaction] = app.discoverInteractions("node.oak-01");
  assert.ok(interaction);
  const result = app.executeInteraction(interaction.id, actor, {
    targetId: interaction.targetId, expectedWorldVersion: interaction.worldVersion, idempotencyKey: "request-001",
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
  const command = { targetId: interaction.targetId, expectedWorldVersion: interaction.worldVersion, idempotencyKey: "request-duplicate" };
  const first = app.executeInteraction(interaction.id, actor, command);
  const second = app.executeInteraction(interaction.id, actor, command);
  assert.equal(first.world.inventory["item.wood"], 1);
  assert.equal(second.world.inventory["item.wood"], 1);
  assert.equal(second.replayed, true);
});

test("stale, forged, unsupported and unauthenticated requests are rejected", () => {
  const app = createGameApplication();
  const [interaction] = app.discoverInteractions("node.oak-01");
  assert.ok(interaction);
  assert.throws(() => app.executeInteraction(interaction.id, actor, {
    targetId: interaction.targetId, expectedWorldVersion: 0, idempotencyKey: "stale",
  }), /STALE_WORLD_VERSION/);
  assert.throws(() => app.executeInteraction("interaction.not-published", actor, {
    targetId: interaction.targetId, expectedWorldVersion: 1, idempotencyKey: "forged",
  }), /INTERACTION_NOT_PUBLISHED/);
  assert.throws(() => app.executeInteraction("interaction.gather-berries", actor, {
    targetId: interaction.targetId, expectedWorldVersion: 1, idempotencyKey: "wrong-target",
  }), /TARGET_NOT_SUPPORTED/);
  assert.throws(() => app.executeInteraction(interaction.id, { playerId: "" }, {
    targetId: interaction.targetId, expectedWorldVersion: 1, idempotencyKey: "unauthenticated",
  }), /UNAUTHENTICATED/);
});

test("a second capability is added by registration and content, not by changing Game Core", () => {
  const app = createGameApplication();
  const [interaction] = app.discoverInteractions("node.berry-01");
  assert.ok(interaction);
  const result = app.executeInteraction(interaction.id, actor, {
    targetId: interaction.targetId, expectedWorldVersion: interaction.worldVersion, idempotencyKey: "berries-001",
  });
  assert.equal(result.world.inventory["item.berries"], 1);
});

test("content compiler rejects unknown and incompatible capabilities", () => {
  const registry = new CapabilityRegistry();
  assert.throws(() => compileContent({
    schemaVersion: 1, contentVersion: "bad",
    interactions: [{ id: "bad", capabilityId: "world.unknown", capabilityVersion: 1, title: "Bad", targetKind: "tree" }],
  }, registry), /Unregistered capability/);
});
