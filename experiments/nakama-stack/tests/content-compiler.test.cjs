const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { compileContentBundle } = require("../shared/content-compiler.cjs");

const root = path.resolve(__dirname, "..");
const fixture = JSON.parse(fs.readFileSync(path.join(root, "content", "test-content.json"), "utf8"));
const schema = JSON.parse(fs.readFileSync(path.join(root, "contracts", "content-bundle.schema.json"), "utf8"));

test("compiles the complete fixture into a versioned immutable bundle", () => {
  const result = compileContentBundle(fixture, schema);
  assert.equal(result.bundle.contentVersion, "test-ethelia-slice-001");
  assert.equal(result.bundle.worldId, "world.ethelia.test");
  assert.match(result.contentHash, /^[a-f0-9]{64}$/);
  assert.equal(result.bundle.contentHash, result.contentHash);
  assert.equal(result.bundle.locations.length, 2);
  assert.equal(result.bundle.items.length, 4);
});

test("canonical hash is independent of object property insertion order", () => {
  const reordered = JSON.parse(JSON.stringify(fixture));
  reordered.locations[0] = Object.fromEntries(Object.entries(reordered.locations[0]).reverse());
  const first = compileContentBundle(fixture, schema);
  const second = compileContentBundle(reordered, schema);
  assert.equal(first.contentHash, second.contentHash);
});

test("rejects duplicate stable item IDs", () => {
  const invalid = JSON.parse(JSON.stringify(fixture));
  invalid.items.push(JSON.parse(JSON.stringify(invalid.items[0])));
  assert.throws(() => compileContentBundle(invalid, schema), /Duplicate item id/);
});

test("rejects dangling content relationships", () => {
  const invalid = JSON.parse(JSON.stringify(fixture));
  invalid.locations[0].resourceNodes[0].itemId = "item.missing";
  assert.throws(() => compileContentBundle(invalid, schema), /references missing item/);
});

test("rejects out-of-range authoring values", () => {
  const invalid = JSON.parse(JSON.stringify(fixture));
  invalid.locations[0].resourceNodes[0].quantityPerGather = 0;
  assert.throws(() => compileContentBundle(invalid, schema), /Content schema validation failed/);
});

test("requires a stable world ID independent of content version", () => {
  const invalid = JSON.parse(JSON.stringify(fixture));
  delete invalid.worldId;
  assert.throws(() => compileContentBundle(invalid, schema), /Content schema validation failed/);
});
