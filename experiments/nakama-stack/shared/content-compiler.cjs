const crypto = require("node:crypto");
const Ajv2020 = require("ajv/dist/2020");

function sortValue(value) {
  if (Array.isArray(value)) {
    return value.map(sortValue).sort((a, b) => {
      const key = (x) => x && typeof x === "object" ? (x.id || x.itemId || x.type || "") : String(x);
      return String(key(a)).localeCompare(String(key(b)));
    });
  }
  if (value && typeof value === "object") {
    const result = {};
    Object.keys(value).sort().forEach((key) => { result[key] = sortValue(value[key]); });
    return result;
  }
  return value;
}

function assertUnique(items, label) {
  const seen = new Set();
  for (const item of items) {
    if (seen.has(item.id)) throw new Error("Duplicate " + label + " id: " + item.id);
    seen.add(item.id);
  }
  return seen;
}

function assertReferences(bundle) {
  const locations = assertUnique(bundle.locations, "location");
  const items = assertUnique(bundle.items, "item");
  assertUnique(bundle.recipes, "recipe");
  assertUnique(bundle.quests, "quest");
  assertUnique(bundle.enemies, "enemy");
  const nodes = new Set();

  for (const location of bundle.locations) {
    for (const target of location.connections) {
      if (!locations.has(target)) throw new Error("Location " + location.id + " connects to missing location " + target);
    }
    for (const node of location.resourceNodes) {
      if (nodes.has(node.id)) throw new Error("Duplicate resource node id: " + node.id);
      nodes.add(node.id);
      if (!items.has(node.itemId)) throw new Error("Resource node " + node.id + " references missing item " + node.itemId);
    }
  }

  const checkAmounts = (amounts, owner) => {
    for (const amount of amounts || []) {
      if (!items.has(amount.itemId)) throw new Error(owner + " references missing item " + amount.itemId);
    }
  };
  for (const recipe of bundle.recipes) {
    checkAmounts(recipe.ingredients, "Recipe " + recipe.id + " ingredients");
    checkAmounts(recipe.outputs, "Recipe " + recipe.id + " outputs");
  }
  for (const quest of bundle.quests) {
    for (const objective of quest.objectives) {
      if (!items.has(objective.itemId)) throw new Error("Quest " + quest.id + " references missing item " + objective.itemId);
    }
    checkAmounts(quest.rewards.items, "Quest " + quest.id + " rewards");
  }
  for (const enemy of bundle.enemies) {
    if (!locations.has(enemy.locationId)) throw new Error("Enemy " + enemy.id + " references missing location " + enemy.locationId);
    checkAmounts(enemy.rewards.items, "Enemy " + enemy.id + " rewards");
  }

  const english = bundle.texts.en;
  if (!english) throw new Error("Default locale texts.en is required.");
  const keys = [];
  for (const location of bundle.locations) keys.push(location.nameKey, location.descriptionKey);
  for (const item of bundle.items) keys.push(item.nameKey, item.descriptionKey);
  for (const recipe of bundle.recipes) keys.push(recipe.nameKey);
  for (const quest of bundle.quests) keys.push(quest.titleKey, quest.descriptionKey);
  for (const enemy of bundle.enemies) keys.push(enemy.nameKey);
  for (const key of keys) if (!english[key]) throw new Error("Missing default locale text key: " + key);
}

function compileContentBundle(source, schema) {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  const validate = ajv.compile(schema);
  if (!validate(source)) {
    throw new Error("Content schema validation failed:\n" + ajv.errorsText(validate.errors, { separator: "\n" }));
  }
  assertReferences(source);
  const canonicalJson = JSON.stringify(sortValue(source));
  const contentHash = crypto.createHash("sha256").update(canonicalJson, "utf8").digest("hex");
  const bundle = Object.assign({}, sortValue(source), { contentHash });
  return { bundle, contentHash, canonicalJson };
}

module.exports = { compileContentBundle };
