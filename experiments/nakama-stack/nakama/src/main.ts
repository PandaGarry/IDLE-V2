type PlayerState = {
  schemaVersion: number;
  character: { id: string; displayName: string } | null;
  locationId: string | null;
  inventory: { [itemId: string]: number };
  xp: number;
  coins: number;
  level: number;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  quests: { [questId: string]: { status: string; progress: { [itemId: string]: number } } };
  combat: { enemyId: string; enemyHp: number; startedByCommandId: string } | null;
  receipts: {
    [commandId: string]: {
      ok: boolean;
      itemId: string;
      quantity: number;
      inventory: { [itemId: string]: number };
      nodeRemaining: number;
    };
  };
};

type WorldState = {
  contentVersion: string;
  contentHash: string;
  nodes: {
    [nodeId: string]: {
      locationId: string;
      remaining: number;
      itemId: string;
      quantityPerGather: number;
    };
  };
};

type ContentBundle = {
  schemaVersion: number;
  contentVersion: string;
  contentHash: string;
  texts: { [locale: string]: { [key: string]: string } };
  locations: Array<{
    id: string;
    nameKey: string;
    descriptionKey: string;
    connections: string[];
    resourceNodes: Array<{
      id: string;
      itemId: string;
      quantityPerGather: number;
      initialRemaining: number;
    }>;
  }>;
  items: Array<{
    id: string;
    nameKey: string;
    descriptionKey: string;
    kind: string;
    stackLimit: number;
    effect?: { type: string; amount: number };
  }>;
  recipes: any[];
  quests: any[];
  enemies: any[];
};

type FeatureResult = {
  player: PlayerState;
  world?: WorldState;
  worldChanged?: boolean;
  response: any;
};

type FeatureHandler = (
  player: PlayerState,
  world: WorldState,
  bundle: ContentBundle,
  payload: { [key: string]: any },
  commandId: string
) => FeatureResult;

function clonePlayerState(player: PlayerState): PlayerState {
  return {
    schemaVersion: player.schemaVersion,
    character: player.character ? { id: player.character.id, displayName: player.character.displayName } : null,
    locationId: player.locationId,
    inventory: Object.assign({}, player.inventory),
    xp: player.xp,
    coins: player.coins,
    level: player.level,
    hp: player.hp,
    maxHp: player.maxHp,
    attack: player.attack,
    defense: player.defense,
    quests: JSON.parse(JSON.stringify(player.quests || {})),
    combat: player.combat ? {
      enemyId: player.combat.enemyId,
      enemyHp: player.combat.enemyHp,
      startedByCommandId: player.combat.startedByCommandId
    } : null,
    receipts: player.receipts || {}
  };
}

function findContentById(items: any[], id: string): any | null {
  for (let i = 0; i < items.length; i++) if (items[i].id === id) return items[i];
  return null;
}

function requireItem(bundle: ContentBundle, itemId: string): any {
  const item = findContentById(bundle.items, itemId);
  if (!item) throw fail("Unknown item: " + itemId, nkruntime.Codes.FAILED_PRECONDITION);
  return item;
}

function addItems(inventory: { [itemId: string]: number }, bundle: ContentBundle, amounts: any[]): void {
  for (let i = 0; i < amounts.length; i++) {
    const amount = amounts[i];
    const item = requireItem(bundle, amount.itemId);
    const quantity = amount.quantity;
    if (typeof quantity !== "number" || !isFinite(quantity) || quantity < 1 || Math.floor(quantity) !== quantity) {
      throw fail("Item quantities must be positive integers.", nkruntime.Codes.INVALID_ARGUMENT);
    }
    const next = (inventory[amount.itemId] || 0) + quantity;
    if (next > item.stackLimit) {
      throw fail("Inventory stack limit exceeded for " + amount.itemId + ".", nkruntime.Codes.FAILED_PRECONDITION);
    }
    inventory[amount.itemId] = next;
  }
}

function removeItems(inventory: { [itemId: string]: number }, amounts: any[]): void {
  const totals: { [itemId: string]: number } = {};
  for (let i = 0; i < amounts.length; i++) {
    const amount = amounts[i];
    const quantity = amount.quantity;
    if (typeof amount.itemId !== "string" || typeof quantity !== "number" ||
        !isFinite(quantity) || quantity < 1 || Math.floor(quantity) !== quantity) {
      throw fail("Item quantities must be positive integers with valid item IDs.", nkruntime.Codes.INVALID_ARGUMENT);
    }
    totals[amount.itemId] = (totals[amount.itemId] || 0) + quantity;
  }
  Object.keys(totals).forEach(function(itemId: string): void {
    if ((inventory[itemId] || 0) < totals[itemId]) {
      throw fail("Insufficient item quantity: " + itemId + ".", nkruntime.Codes.FAILED_PRECONDITION);
    }
  });
  Object.keys(totals).forEach(function(itemId: string): void {
    inventory[itemId] -= totals[itemId];
    if (inventory[itemId] === 0) delete inventory[itemId];
  });
}

function applyRewards(player: PlayerState, bundle: ContentBundle, rewards: any): void {
  const xp = rewards && typeof rewards.xp === "number" ? rewards.xp : 0;
  const coins = rewards && typeof rewards.coins === "number" ? rewards.coins : 0;
  if (!isFinite(xp) || !isFinite(coins) || xp < 0 || coins < 0 || Math.floor(xp) !== xp || Math.floor(coins) !== coins) {
    throw fail("Reward values must be non-negative integers.", nkruntime.Codes.INVALID_ARGUMENT);
  }
  player.xp += xp;
  player.coins += coins;
  if (rewards && Array.isArray(rewards.items)) addItems(player.inventory, bundle, rewards.items);
}

const FEATURE_COMMANDS: { [action: string]: FeatureHandler } = {
  "world.gather": function(player, world, bundle, payload): FeatureResult {
    const nodeId = typeof payload.nodeId === "string" ? payload.nodeId : "";
    const node = world.nodes[nodeId];
    if (!node) throw fail("Unknown resource node.", nkruntime.Codes.NOT_FOUND);
    if (player.locationId !== node.locationId) {
      throw fail("The character is not at this resource node's location.", nkruntime.Codes.FAILED_PRECONDITION);
    }
    if (node.remaining < node.quantityPerGather) {
      throw fail("This resource node is depleted.", nkruntime.Codes.FAILED_PRECONDITION);
    }
    const nextPlayer = clonePlayerState(player);
    addItems(nextPlayer.inventory, bundle, [{ itemId: node.itemId, quantity: node.quantityPerGather }]);
    const nextWorld: WorldState = {
      contentVersion: world.contentVersion,
      contentHash: world.contentHash,
      nodes: Object.assign({}, world.nodes)
    };
    nextWorld.nodes[nodeId] = Object.assign({}, node, { remaining: node.remaining - node.quantityPerGather });
    return {
      player: nextPlayer,
      world: nextWorld,
      worldChanged: true,
      response: {
        itemId: node.itemId,
        quantity: node.quantityPerGather,
        inventory: nextPlayer.inventory,
        nodeRemaining: nextWorld.nodes[nodeId].remaining
      }
    };
  },

  "world.travel": function(player, world, bundle, payload): FeatureResult {
    const destinationId = typeof payload.destinationId === "string" ? payload.destinationId : (typeof payload.locationId === "string" ? payload.locationId : "");
    const current = findContentById(bundle.locations, player.locationId || "");
    const destination = findContentById(bundle.locations, destinationId);
    if (!current || !destination || current.connections.indexOf(destinationId) === -1) {
      throw fail("The destination is unknown or not directly connected.", nkruntime.Codes.FAILED_PRECONDITION);
    }
    const nextPlayer = clonePlayerState(player);
    nextPlayer.locationId = destinationId;
    return {
      player: nextPlayer,
      response: { locationId: destinationId, locationNameKey: destination.nameKey }
    };
  },

  "crafting.craft": function(player, world, bundle, payload): FeatureResult {
    const recipeId = typeof payload.recipeId === "string" ? payload.recipeId : "";
    const recipe = findContentById(bundle.recipes, recipeId);
    if (!recipe) throw fail("Unknown crafting recipe.", nkruntime.Codes.NOT_FOUND);
    const nextPlayer = clonePlayerState(player);
    removeItems(nextPlayer.inventory, recipe.ingredients || []);
    addItems(nextPlayer.inventory, bundle, recipe.outputs || []);
    return {
      player: nextPlayer,
      response: { recipeId: recipeId, inventory: nextPlayer.inventory }
    };
  },

  "quest.accept": function(player, world, bundle, payload): FeatureResult {
    const questId = typeof payload.questId === "string" ? payload.questId : "";
    const quest = findContentById(bundle.quests, questId);
    if (!quest) throw fail("Unknown quest.", nkruntime.Codes.NOT_FOUND);
    if (player.quests[questId]) throw fail("Quest was already accepted or completed.", nkruntime.Codes.ALREADY_EXISTS);
    const nextPlayer = clonePlayerState(player);
    nextPlayer.quests[questId] = { status: "accepted", progress: {} };
    return { player: nextPlayer, response: { questId: questId, status: "accepted" } };
  },

  "quest.complete": function(player, world, bundle, payload): FeatureResult {
    const questId = typeof payload.questId === "string" ? payload.questId : "";
    const quest = findContentById(bundle.quests, questId);
    const current = player.quests[questId];
    if (!quest || !current || current.status !== "accepted") {
      throw fail("Quest is not active.", nkruntime.Codes.FAILED_PRECONDITION);
    }
    const required: any[] = [];
    for (let i = 0; i < (quest.objectives || []).length; i++) {
      const objective = quest.objectives[i];
      if (objective.type !== "collect") {
        throw fail("Unsupported quest objective type.", nkruntime.Codes.FAILED_PRECONDITION);
      }
      required.push({ itemId: objective.itemId, quantity: objective.quantity });
    }
    const nextPlayer = clonePlayerState(player);
    removeItems(nextPlayer.inventory, required);
    applyRewards(nextPlayer, bundle, quest.rewards || {});
    nextPlayer.quests[questId] = { status: "completed", progress: {} };
    return {
      player: nextPlayer,
      response: { questId: questId, status: "completed", inventory: nextPlayer.inventory, xp: nextPlayer.xp, coins: nextPlayer.coins }
    };
  },

  "quests.accept": function(player, world, bundle, payload): FeatureResult {
    return FEATURE_COMMANDS["quest.accept"](player, world, bundle, payload, "");
  },

  "quests.claim": function(player, world, bundle, payload): FeatureResult {
    const questId = typeof payload.questId === "string" ? payload.questId : "";
    const quest = findContentById(bundle.quests, questId);
    const current = player.quests[questId];
    if (!quest || !current || current.status !== "accepted") {
      throw fail("Quest is not active.", nkruntime.Codes.FAILED_PRECONDITION);
    }
    for (let i = 0; i < (quest.objectives || []).length; i++) {
      const objective = quest.objectives[i];
      if (objective.type !== "collect" || (player.inventory[objective.itemId] || 0) < objective.quantity) {
        throw fail("Quest objectives are not complete.", nkruntime.Codes.FAILED_PRECONDITION);
      }
    }
    const nextPlayer = clonePlayerState(player);
    applyRewards(nextPlayer, bundle, quest.rewards || {});
    nextPlayer.quests[questId] = { status: "claimed", progress: {} };
    return {
      player: nextPlayer,
      response: { questId: questId, status: "claimed", inventory: nextPlayer.inventory, xp: nextPlayer.xp, coins: nextPlayer.coins }
    };
  },

  "combat.start": function(player, world, bundle, payload, commandId): FeatureResult {
    const enemyId = typeof payload.enemyId === "string" ? payload.enemyId : "";
    const enemy = findContentById(bundle.enemies, enemyId);
    if (!enemy || enemy.locationId !== player.locationId) {
      throw fail("Enemy is unknown or not present at this location.", nkruntime.Codes.FAILED_PRECONDITION);
    }
    if (player.combat) throw fail("An encounter is already active.", nkruntime.Codes.FAILED_PRECONDITION);
    const nextPlayer = clonePlayerState(player);
    nextPlayer.combat = { enemyId: enemyId, enemyHp: enemy.maxHp, startedByCommandId: commandId };
    return { player: nextPlayer, response: { enemyId: enemyId, started: true, enemyHp: enemy.maxHp } };
  },

  "items.use": function(player, world, bundle, payload): FeatureResult {
    const itemId = typeof payload.itemId === "string" ? payload.itemId : "";
    const item = requireItem(bundle, itemId);
    if (!item.effect || item.effect.type !== "heal" || typeof item.effect.amount !== "number" ||
        !isFinite(item.effect.amount) || item.effect.amount < 1) {
      throw fail("This item has no supported usable effect.", nkruntime.Codes.FAILED_PRECONDITION);
    }
    const nextPlayer = clonePlayerState(player);
    removeItems(nextPlayer.inventory, [{ itemId: itemId, quantity: 1 }]);
    nextPlayer.hp = Math.min(nextPlayer.maxHp, nextPlayer.hp + item.effect.amount);
    return { player: nextPlayer, response: { itemId: itemId, hp: nextPlayer.hp, inventory: nextPlayer.inventory } };
  },

  "combat.attack": function(player, world, bundle, payload, commandId): FeatureResult {
    const enemyId = typeof payload.enemyId === "string" ? payload.enemyId : "";
    const enemy = findContentById(bundle.enemies, enemyId);
    if (!enemy || enemy.locationId !== player.locationId) {
      throw fail("Enemy is unknown or not present at this location.", nkruntime.Codes.FAILED_PRECONDITION);
    }
    const nextPlayer = clonePlayerState(player);
    let enemyHp = enemy.maxHp;
    if (nextPlayer.combat) {
      if (nextPlayer.combat.enemyId !== enemyId) {
        throw fail("Finish or retreat from the current encounter first.", nkruntime.Codes.FAILED_PRECONDITION);
      }
      enemyHp = nextPlayer.combat.enemyHp;
    }
    const dealt = Math.max(1, nextPlayer.attack - enemy.defense);
    enemyHp = Math.max(0, enemyHp - dealt);
    if (enemyHp === 0) {
      applyRewards(nextPlayer, bundle, enemy.rewards || {});
      nextPlayer.combat = null;
      return {
        player: nextPlayer,
        response: { enemyId: enemyId, enemyDefeated: true, victory: true, enemyHp: 0, hp: nextPlayer.hp, xp: nextPlayer.xp, coins: nextPlayer.coins, inventory: nextPlayer.inventory }
      };
    }
    const received = Math.max(1, enemy.attack - nextPlayer.defense);
    nextPlayer.hp = Math.max(0, nextPlayer.hp - received);
    if (nextPlayer.hp === 0) {
      nextPlayer.hp = 1;
      nextPlayer.combat = null;
      return {
        player: nextPlayer,
        response: { enemyId: enemyId, enemyDefeated: false, playerDefeated: true, enemyHp: enemyHp, hp: nextPlayer.hp }
      };
    }
    nextPlayer.combat = { enemyId: enemyId, enemyHp: enemyHp, startedByCommandId: nextPlayer.combat ? nextPlayer.combat.startedByCommandId : commandId };
    return {
      player: nextPlayer,
      response: { enemyId: enemyId, enemyDefeated: false, enemyHp: enemyHp, hp: nextPlayer.hp, damageDealt: dealt, damageReceived: received }
    };
  },

  "combat.retreat": function(player, world, bundle, payload): FeatureResult {
    if (!player.combat) throw fail("There is no active encounter.", nkruntime.Codes.FAILED_PRECONDITION);
    const nextPlayer = clonePlayerState(player);
    const enemyId = nextPlayer.combat ? nextPlayer.combat.enemyId : "";
    nextPlayer.combat = null;
    return { player: nextPlayer, response: { retreated: true, enemyId: enemyId, hp: nextPlayer.hp } };
  }
};

const PLAYER_COLLECTION = "players";
const PLAYER_KEY = "state";
const WORLD_COLLECTION = "world";
const CONTENT_BUNDLE_COLLECTION = "content_bundles";
const CONTENT_STATE_COLLECTION = "content_state";
const ACTIVE_CONTENT_KEY = "active";

function fail(message: string, code: nkruntime.Codes): nkruntime.Error {
  return { message: message, code: code };
}

function parsePayload(payload: string): { [key: string]: any } {
  let value: any;
  try {
    value = JSON.parse(payload || "{}");
  } catch (_error) {
    throw fail("Payload must be valid JSON.", nkruntime.Codes.INVALID_ARGUMENT);
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw fail("Payload must be a JSON object.", nkruntime.Codes.INVALID_ARGUMENT);
  }
  return value;
}

function requireUser(ctx: nkruntime.Context): string {
  if (!ctx.userId) {
    throw fail("An authenticated player session is required.", nkruntime.Codes.UNAUTHENTICATED);
  }
  return ctx.userId;
}

function readPlayer(nk: nkruntime.Nakama, userId: string): nkruntime.StorageObject | null {
  const objects = nk.storageRead([{ collection: PLAYER_COLLECTION, key: PLAYER_KEY, userId: userId }]);
  return objects.length > 0 ? objects[0] : null;
}

function initialPlayerState(): PlayerState {
  return {
    schemaVersion: 2,
    character: null,
    locationId: null,
    inventory: {},
    xp: 0,
    coins: 0,
    level: 1,
    hp: 20,
    maxHp: 20,
    attack: 5,
    defense: 1,
    quests: {},
    combat: null,
    receipts: {}
  };
}

function ensurePlayer(nk: nkruntime.Nakama, userId: string): PlayerState {
  const existing = readPlayer(nk, userId);
  if (existing) {
    const saved = existing.value as any;
    if (saved.schemaVersion === 2 && saved.inventory && saved.locationId !== undefined && saved.quests && Object.prototype.hasOwnProperty.call(saved, "combat")) {
      return saved as PlayerState;
    }

    const bundle = readActiveBundle(nk);
    const migratedInventory: { [itemId: string]: number } = {};
    if (saved.inventory && typeof saved.inventory === "object") {
      for (const itemId in saved.inventory) {
        if (Object.prototype.hasOwnProperty.call(saved.inventory, itemId)) {
          const stableItemId = itemId === "berries" ? "item.wild-berries" : itemId;
          const quantity = Number(saved.inventory[itemId]);
          if (quantity > 0 && isFinite(quantity)) migratedInventory[stableItemId] = quantity;
        }
      }
    }
    const migrated: PlayerState = {
      schemaVersion: 2,
      character: saved.character || null,
      locationId: saved.locationId || (bundle.locations[0] ? bundle.locations[0].id : null),
      inventory: migratedInventory,
      xp: Number(saved.xp) || 0,
      coins: Number(saved.coins) || 0,
      level: Math.max(1, Number(saved.level) || 1),
      hp: Math.max(1, Number(saved.hp) || 20),
      maxHp: Math.max(1, Number(saved.maxHp) || 20),
      attack: Math.max(1, Number(saved.attack) || 5),
      defense: Math.max(0, Number(saved.defense) || 1),
      quests: saved.quests || {},
      combat: saved.combat || null,
      receipts: saved.receipts || {}
    };
    nk.storageWrite([{
      collection: PLAYER_COLLECTION,
      key: PLAYER_KEY,
      userId: userId,
      value: migrated,
      version: existing.version,
      permissionRead: 1,
      permissionWrite: 0
    }]);
    return migrated;
  }

  const initial = initialPlayerState();
  try {
    nk.storageWrite([{
      collection: PLAYER_COLLECTION,
      key: PLAYER_KEY,
      userId: userId,
      value: initial,
      version: "*",
      permissionRead: 1,
      permissionWrite: 0
    }]);
    return initial;
  } catch (error) {
    const raced = readPlayer(nk, userId);
    if (raced) return raced.value as PlayerState;
    throw error;
  }
}

function sortCanonicalValue(value: any): any {
  if (Array.isArray(value)) {
    return value.map(sortCanonicalValue).sort(function(a: any, b: any): number {
      const key = function(item: any): string {
        return item && typeof item === "object" ? (item.id || item.itemId || item.type || "") : String(item);
      };
      return String(key(a)).localeCompare(String(key(b)));
    });
  }
  if (value && typeof value === "object") {
    const result: { [key: string]: any } = {};
    Object.keys(value).sort().forEach(function(key: string): void {
      result[key] = sortCanonicalValue(value[key]);
    });
    return result;
  }
  return value;
}

function verifyContentHash(nk: nkruntime.Nakama, bundle: any): void {
  const source: { [key: string]: any } = {};
  Object.keys(bundle).forEach(function(key: string): void {
    if (key !== "contentHash") source[key] = bundle[key];
  });
  const canonicalJson = JSON.stringify(sortCanonicalValue(source));
  const calculatedHash = nk.sha256Hash(canonicalJson);
  if (calculatedHash !== bundle.contentHash) {
    throw fail("Content bundle SHA-256 does not match its canonical payload.", nkruntime.Codes.INVALID_ARGUMENT);
  }
}

function validateRuntimeBundle(bundle: any): void {
  if (!bundle || typeof bundle !== "object" || Array.isArray(bundle)) {
    throw fail("Content bundle must be a JSON object.", nkruntime.Codes.INVALID_ARGUMENT);
  }
  if (bundle.schemaVersion !== 1 || typeof bundle.contentVersion !== "string" ||
      bundle.contentVersion.length < 3 || bundle.contentVersion.length > 80) {
    throw fail("Unsupported content schema or version.", nkruntime.Codes.INVALID_ARGUMENT);
  }
  if (typeof bundle.contentHash !== "string" || !/^[a-f0-9]{64}$/.test(bundle.contentHash)) {
    throw fail("A valid SHA-256 content hash is required.", nkruntime.Codes.INVALID_ARGUMENT);
  }
  const groups = ["locations", "items", "recipes", "quests", "enemies"];
  for (let i = 0; i < groups.length; i++) {
    if (!Array.isArray(bundle[groups[i]]) || bundle[groups[i]].length > 1000) {
      throw fail("Invalid or oversized content collection: " + groups[i], nkruntime.Codes.INVALID_ARGUMENT);
    }
  }
  if (!bundle.texts || typeof bundle.texts !== "object" || !bundle.texts.en) {
    throw fail("The default English locale is required.", nkruntime.Codes.INVALID_ARGUMENT);
  }

  const locationIds: { [id: string]: boolean } = {};
  const itemIds: { [id: string]: boolean } = {};
  const nodeIds: { [id: string]: boolean } = {};
  for (let i = 0; i < bundle.locations.length; i++) {
    const location = bundle.locations[i];
    if (!location || typeof location.id !== "string" || locationIds[location.id]) {
      throw fail("Location IDs must be valid and unique.", nkruntime.Codes.INVALID_ARGUMENT);
    }
    locationIds[location.id] = true;
  }
  for (let i = 0; i < bundle.items.length; i++) {
    const item = bundle.items[i];
    if (!item || typeof item.id !== "string" || itemIds[item.id] ||
        typeof item.stackLimit !== "number" || item.stackLimit < 1 || item.stackLimit > 9999) {
      throw fail("Item definitions must have unique IDs and bounded stack limits.", nkruntime.Codes.INVALID_ARGUMENT);
    }
    itemIds[item.id] = true;
  }
  for (let i = 0; i < bundle.locations.length; i++) {
    const location = bundle.locations[i];
    if (!Array.isArray(location.resourceNodes) || !Array.isArray(location.connections)) {
      throw fail("Location connections and resource nodes must be arrays.", nkruntime.Codes.INVALID_ARGUMENT);
    }
    for (let j = 0; j < location.connections.length; j++) {
      if (!locationIds[location.connections[j]]) {
        throw fail("Location connection references an unknown location.", nkruntime.Codes.INVALID_ARGUMENT);
      }
    }
    for (let j = 0; j < location.resourceNodes.length; j++) {
      const node = location.resourceNodes[j];
      if (!node || typeof node.id !== "string" || nodeIds[node.id] || !itemIds[node.itemId] ||
          typeof node.quantityPerGather !== "number" || node.quantityPerGather < 1 ||
          typeof node.initialRemaining !== "number" || node.initialRemaining < 0) {
        throw fail("Resource node definition is invalid or references an unknown item.", nkruntime.Codes.INVALID_ARGUMENT);
      }
      nodeIds[node.id] = true;
    }
  }

  const validateItemAmounts = function(amounts: any[]): void {
    if (!Array.isArray(amounts)) throw fail("Item amount list is invalid.", nkruntime.Codes.INVALID_ARGUMENT);
    for (let i = 0; i < amounts.length; i++) {
      if (!itemIds[amounts[i].itemId] || typeof amounts[i].quantity !== "number" ||
          amounts[i].quantity < 1 || amounts[i].quantity > 9999 || Math.floor(amounts[i].quantity) !== amounts[i].quantity) {
        throw fail("Content references an invalid item amount.", nkruntime.Codes.INVALID_ARGUMENT);
      }
    }
  };
  for (let i = 0; i < bundle.recipes.length; i++) {
    validateItemAmounts(bundle.recipes[i].ingredients);
    validateItemAmounts(bundle.recipes[i].outputs);
  }
  for (let i = 0; i < bundle.quests.length; i++) {
    const quest = bundle.quests[i];
    if (!Array.isArray(quest.objectives) || quest.objectives.length === 0) {
      throw fail("Quest objectives are required.", nkruntime.Codes.INVALID_ARGUMENT);
    }
    for (let j = 0; j < quest.objectives.length; j++) {
      if (!itemIds[quest.objectives[j].itemId] || quest.objectives[j].quantity < 1) {
        throw fail("Quest objective references an invalid item or quantity.", nkruntime.Codes.INVALID_ARGUMENT);
      }
    }
    if (quest.rewards.items) validateItemAmounts(quest.rewards.items);
  }
  for (let i = 0; i < bundle.enemies.length; i++) {
    const enemy = bundle.enemies[i];
    if (!locationIds[enemy.locationId] || enemy.maxHp < 1 || enemy.attack < 0 || enemy.defense < 0) {
      throw fail("Enemy definition is invalid or references an unknown location.", nkruntime.Codes.INVALID_ARGUMENT);
    }
    if (enemy.rewards.items) validateItemAmounts(enemy.rewards.items);
  }
}

function installContentBundle(nk: nkruntime.Nakama, bundle: ContentBundle): void {
  validateRuntimeBundle(bundle);
  verifyContentHash(nk, bundle);
  const bundleKey = "bundle-" + bundle.contentHash;
  nk.storageWriteRetry(
    [
      { collection: CONTENT_BUNDLE_COLLECTION, key: bundleKey, userId: "" },
      { collection: CONTENT_STATE_COLLECTION, key: ACTIVE_CONTENT_KEY, userId: "" }
    ],
    function(objects: nkruntime.StorageObject[]): nkruntime.StorageWriteRequest[] {
      let existingBundle: nkruntime.StorageObject | null = null;
      let activePointer: nkruntime.StorageObject | null = null;
      for (let i = 0; i < objects.length; i++) {
        if (objects[i].collection === CONTENT_BUNDLE_COLLECTION && objects[i].key === bundleKey) existingBundle = objects[i];
        if (objects[i].collection === CONTENT_STATE_COLLECTION && objects[i].key === ACTIVE_CONTENT_KEY) activePointer = objects[i];
      }

      if (existingBundle && JSON.stringify(existingBundle.value) !== JSON.stringify(bundle)) {
        throw fail("Immutable content hash collision or non-canonical bundle detected.", nkruntime.Codes.ALREADY_EXISTS);
      }
      if (activePointer && activePointer.value.contentHash === bundle.contentHash) return [];

      const writes: nkruntime.StorageWriteRequest[] = [];
      if (!existingBundle) {
        writes.push({
          collection: CONTENT_BUNDLE_COLLECTION,
          key: bundleKey,
          userId: undefined,
          value: bundle,
          version: "*",
          permissionRead: 0,
          permissionWrite: 0
        });
      }
      writes.push({
        collection: CONTENT_STATE_COLLECTION,
        key: ACTIVE_CONTENT_KEY,
        userId: undefined,
        value: { contentVersion: bundle.contentVersion, contentHash: bundle.contentHash },
        version: activePointer ? activePointer.version : "*",
        permissionRead: 0,
        permissionWrite: 0
      });
      return writes;
    },
    5
  );
}

function ensureInitialContent(nk: nkruntime.Nakama): void {
  const active = nk.storageRead([{ collection: CONTENT_STATE_COLLECTION, key: ACTIVE_CONTENT_KEY, userId: "" }]);
  if (active.length === 0) installContentBundle(nk, CONTENT_BUNDLE as ContentBundle);
}

function readActiveBundle(nk: nkruntime.Nakama): ContentBundle {
  const pointers = nk.storageRead([{ collection: CONTENT_STATE_COLLECTION, key: ACTIVE_CONTENT_KEY, userId: "" }]);
  if (pointers.length === 0) {
    throw fail("No game content has been published.", nkruntime.Codes.FAILED_PRECONDITION);
  }
  const pointer = pointers[0].value;
  const bundles = nk.storageRead([{
    collection: CONTENT_BUNDLE_COLLECTION,
    key: "bundle-" + pointer.contentHash,
    userId: ""
  }]);
  if (bundles.length === 0) {
    throw fail("The active content bundle is missing.", nkruntime.Codes.INTERNAL);
  }
  return bundles[0].value as ContentBundle;
}

function worldStorageKey(bundle: ContentBundle): string {
  return "world-" + bundle.contentHash;
}

function ensureWorld(nk: nkruntime.Nakama, bundle: ContentBundle): void {
  const key = worldStorageKey(bundle);
  const existing = nk.storageRead([{ collection: WORLD_COLLECTION, key: key, userId: "" }]);
  if (existing.length > 0) return;

  const initial: WorldState = {
    contentVersion: bundle.contentVersion,
    contentHash: bundle.contentHash,
    nodes: {}
  };
  for (let i = 0; i < bundle.locations.length; i++) {
    const location = bundle.locations[i];
    for (let j = 0; j < location.resourceNodes.length; j++) {
      const node = location.resourceNodes[j];
      initial.nodes[node.id] = {
        locationId: location.id,
        remaining: node.initialRemaining,
        itemId: node.itemId,
        quantityPerGather: node.quantityPerGather
      };
    }
  }

  try {
    nk.storageWrite([{
      collection: WORLD_COLLECTION,
      key: key,
      userId: undefined,
      value: initial,
      version: "*",
      permissionRead: 0,
      permissionWrite: 0
    }]);
  } catch (error) {
    const raced = nk.storageRead([{ collection: WORLD_COLLECTION, key: key, userId: "" }]);
    if (raced.length === 0) throw error;
  }
}

const rpcBootstrap: nkruntime.RpcFunction = function(
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  _payload: string
): string {
  const userId = requireUser(ctx);
  const state = ensurePlayer(nk, userId);
  const bundle = readActiveBundle(nk);
  ensureWorld(nk, bundle);
  const worldObjects = nk.storageRead([{ collection: WORLD_COLLECTION, key: worldStorageKey(bundle), userId: "" }]);
  return JSON.stringify({
    userId: userId,
    contentVersion: bundle.contentVersion,
    contentHash: bundle.contentHash,
    content: bundle,
    world: worldObjects.length > 0 ? worldObjects[0].value : null,
    character: state.character,
    locationId: state.locationId,
    inventory: state.inventory,
    quests: state.quests,
    combat: state.combat,
    progression: { level: state.level, xp: state.xp, coins: state.coins, hp: state.hp, maxHp: state.maxHp }
  });
};

const rpcCreateCharacter: nkruntime.RpcFunction = function(
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  const userId = requireUser(ctx);
  const input = parsePayload(payload);
  const displayName = typeof input.displayName === "string" ? input.displayName.trim() : "";
  if (displayName.length < 2 || displayName.length > 24 || /[\u0000-\u001f\u007f]/.test(displayName)) {
    throw fail("Character name must contain 2–24 visible characters.", nkruntime.Codes.INVALID_ARGUMENT);
  }

  const bundle = readActiveBundle(nk);
  const startingLocation = bundle.locations[0];
  if (!startingLocation) throw fail("Published content has no starting location.", nkruntime.Codes.FAILED_PRECONDITION);
  ensurePlayer(nk, userId);

  nk.storageWriteRetry(
    [{ collection: PLAYER_COLLECTION, key: PLAYER_KEY, userId: userId }],
    function(objects: nkruntime.StorageObject[]): nkruntime.StorageWriteRequest[] {
      if (objects.length === 0) {
        throw fail("Player state was not initialized.", nkruntime.Codes.FAILED_PRECONDITION);
      }
      const current = objects[0];
      const state = current.value as PlayerState;
      if (state.character) return [];
      const next: PlayerState = {
        schemaVersion: 2,
        character: { id: "character-" + userId, displayName: displayName },
        locationId: startingLocation.id,
        inventory: state.inventory,
        xp: 0,
        coins: 0,
        level: 1,
        hp: 20,
        maxHp: 20,
        attack: 5,
        defense: 1,
        quests: state.quests || {},
        combat: state.combat || null,
        receipts: state.receipts
      };
      return [{
        collection: PLAYER_COLLECTION,
        key: PLAYER_KEY,
        userId: userId,
        value: next,
        version: current.version,
        permissionRead: 1,
        permissionWrite: 0
      }];
    },
    5
  );

  const savedObject = readPlayer(nk, userId);
  if (!savedObject) throw fail("Character creation did not produce a saved state.", nkruntime.Codes.INTERNAL);
  const savedState = savedObject.value as PlayerState;
  return JSON.stringify({
    character: savedState.character,
    locationId: savedState.locationId,
    inventory: savedState.inventory
  });
};

function executeFeatureCommand(
  ctx: nkruntime.Context,
  nk: nkruntime.Nakama,
  payload: string,
  forcedAction?: string
): string {
  const userId = requireUser(ctx);
  const input = parsePayload(payload);
  const commandId = typeof input.commandId === "string" ? input.commandId : "";
  const action = forcedAction || (typeof input.action === "string" ? input.action : "");
  const commandPayload = forcedAction ? { nodeId: input.nodeId } : input.payload;

  if (!/^[A-Za-z0-9_-]{8,80}$/.test(commandId)) {
    throw fail("A unique commandId (8–80 safe characters) is required.", nkruntime.Codes.INVALID_ARGUMENT);
  }
  if (!action || action.length > 80 || !commandPayload || typeof commandPayload !== "object" || Array.isArray(commandPayload)) {
    throw fail("A valid gameplay action and object payload are required.", nkruntime.Codes.INVALID_ARGUMENT);
  }

  ensurePlayer(nk, userId);
  const bundle = readActiveBundle(nk);
  ensureWorld(nk, bundle);
  const worldKey = worldStorageKey(bundle);
  const receiptCollection = "command_receipts";
  let response: any = null;
  const payloadJson = JSON.stringify(commandPayload);

  nk.storageWriteRetry(
    [
      { collection: PLAYER_COLLECTION, key: PLAYER_KEY, userId: userId },
      { collection: WORLD_COLLECTION, key: worldKey, userId: "" },
      { collection: receiptCollection, key: commandId, userId: userId }
    ],
    function(objects: nkruntime.StorageObject[]): nkruntime.StorageWriteRequest[] {
      let playerObject: nkruntime.StorageObject | null = null;
      let worldObject: nkruntime.StorageObject | null = null;
      let receiptObject: nkruntime.StorageObject | null = null;
      for (let i = 0; i < objects.length; i++) {
        if (objects[i].collection === PLAYER_COLLECTION) playerObject = objects[i];
        if (objects[i].collection === WORLD_COLLECTION) worldObject = objects[i];
        if (objects[i].collection === receiptCollection) receiptObject = objects[i];
      }
      if (!playerObject || !worldObject) {
        throw fail("Required player/world state is missing.", nkruntime.Codes.FAILED_PRECONDITION);
      }
      if (receiptObject) {
        const receipt = receiptObject.value;
        if (receipt.action !== action || receipt.payloadJson !== payloadJson) {
          throw fail("Command ID was already used for a different action or payload.", nkruntime.Codes.ALREADY_EXISTS);
        }
        response = receipt.response;
        return [];
      }

      const handler = FEATURE_COMMANDS[action];
      if (!handler) throw fail("Unknown gameplay action: " + action, nkruntime.Codes.NOT_FOUND);
      const currentPlayer = playerObject.value as PlayerState;
      if (!currentPlayer.character) {
        throw fail("Create a character before using gameplay commands.", nkruntime.Codes.FAILED_PRECONDITION);
      }
      const currentWorld = worldObject.value as WorldState;
      const transition = handler(currentPlayer, currentWorld, bundle, commandPayload, commandId);
      response = transition.response;

      const writes: nkruntime.StorageWriteRequest[] = [{
        collection: PLAYER_COLLECTION,
        key: PLAYER_KEY,
        userId: userId,
        value: transition.player,
        version: playerObject.version,
        permissionRead: 1,
        permissionWrite: 0
      }];

      if (transition.worldChanged && transition.world) {
        writes.push({
          collection: WORLD_COLLECTION,
          key: worldKey,
          userId: undefined,
          value: transition.world,
          version: worldObject.version,
          permissionRead: 0,
          permissionWrite: 0
        });
      }

      writes.push({
        collection: receiptCollection,
        key: commandId,
        userId: userId,
        value: { action: action, payloadJson: payloadJson, response: response },
        version: "*",
        permissionRead: 0,
        permissionWrite: 0
      });
      return writes;
    },
    5
  );

  if (response === null || response === undefined) {
    throw fail("Gameplay command completed without a response.", nkruntime.Codes.INTERNAL);
  }
  return JSON.stringify(response);
}

const rpcGameExecute: nkruntime.RpcFunction = function(
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  return executeFeatureCommand(ctx, nk, payload);
};

const rpcGather: nkruntime.RpcFunction = function(
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  return executeFeatureCommand(ctx, nk, payload, "world.gather");
};

const rpcPublishContent: nkruntime.RpcFunction = function(
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (ctx.userId) {
    throw fail("Content publication is server-to-server only.", nkruntime.Codes.PERMISSION_DENIED);
  }
  const bundle = parsePayload(payload) as ContentBundle;
  installContentBundle(nk, bundle);
  return JSON.stringify({
    ok: true,
    contentVersion: bundle.contentVersion,
    contentHash: bundle.contentHash
  });
};

let InitModule: nkruntime.InitModule = function(
  _ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  initializer: nkruntime.Initializer
): void {
  ensureInitialContent(nk);
  const activeBundle = readActiveBundle(nk);
  ensureWorld(nk, activeBundle);
  initializer.registerRpc("game.bootstrap", rpcBootstrap);
  initializer.registerRpc("player.create_character", rpcCreateCharacter);
  initializer.registerRpc("world.gather", rpcGather);
  initializer.registerRpc("game.execute", rpcGameExecute);
  initializer.registerRpc("content.publish", rpcPublishContent);
  logger.info("IDLE Nakama game runtime initialized; content=%s hash=%s", activeBundle.contentVersion, activeBundle.contentHash);
};
