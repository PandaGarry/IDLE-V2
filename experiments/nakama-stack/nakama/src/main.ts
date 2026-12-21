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
  }>;
  recipes: any[];
  quests: any[];
  enemies: any[];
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
    receipts: {}
  };
}

function ensurePlayer(nk: nkruntime.Nakama, userId: string): PlayerState {
  const existing = readPlayer(nk, userId);
  if (existing) {
    const saved = existing.value as any;
    if (saved.schemaVersion === 2 && saved.inventory && saved.locationId !== undefined) {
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
}

function installContentBundle(nk: nkruntime.Nakama, bundle: ContentBundle): void {
  validateRuntimeBundle(bundle);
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

const rpcGather: nkruntime.RpcFunction = function(
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  const userId = requireUser(ctx);
  const input = parsePayload(payload);
  const commandId = typeof input.commandId === "string" ? input.commandId : "";
  const nodeId = typeof input.nodeId === "string" ? input.nodeId : "";
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(commandId)) {
    throw fail("A unique commandId (8–80 safe characters) is required.", nkruntime.Codes.INVALID_ARGUMENT);
  }
  if (!nodeId || nodeId.length > 96) {
    throw fail("A valid resource node ID is required.", nkruntime.Codes.INVALID_ARGUMENT);
  }

  ensurePlayer(nk, userId);
  const bundle = readActiveBundle(nk);
  ensureWorld(nk, bundle);
  const key = worldStorageKey(bundle);
  let nodeDefinition: any = null;
  for (let i = 0; i < bundle.locations.length; i++) {
    const nodes = bundle.locations[i].resourceNodes;
    for (let j = 0; j < nodes.length; j++) {
      if (nodes[j].id === nodeId) nodeDefinition = { locationId: bundle.locations[i].id, node: nodes[j] };
    }
  }
  if (!nodeDefinition) throw fail("Unknown resource node.", nkruntime.Codes.NOT_FOUND);

  let response: {
    ok: boolean;
    itemId: string;
    quantity: number;
    inventory: { [itemId: string]: number };
    nodeRemaining: number;
  } | null = null;

  nk.storageWriteRetry(
    [
      { collection: PLAYER_COLLECTION, key: PLAYER_KEY, userId: userId },
      { collection: WORLD_COLLECTION, key: key, userId: "" }
    ],
    function(objects: nkruntime.StorageObject[]): nkruntime.StorageWriteRequest[] {
      let playerObject: nkruntime.StorageObject | null = null;
      let worldObject: nkruntime.StorageObject | null = null;
      for (let i = 0; i < objects.length; i++) {
        if (objects[i].collection === PLAYER_COLLECTION) playerObject = objects[i];
        if (objects[i].collection === WORLD_COLLECTION) worldObject = objects[i];
      }
      if (!playerObject || !worldObject) {
        throw fail("Required player/world state is missing.", nkruntime.Codes.FAILED_PRECONDITION);
      }

      const player = playerObject.value as PlayerState;
      const prior = player.receipts[commandId];
      if (prior) {
        response = prior;
        return [];
      }
      if (!player.character) throw fail("Create a character before gathering.", nkruntime.Codes.FAILED_PRECONDITION);
      if (player.locationId !== nodeDefinition.locationId) {
        throw fail("Travel to the resource node's location before gathering.", nkruntime.Codes.FAILED_PRECONDITION);
      }

      const world = worldObject.value as WorldState;
      const node = world.nodes[nodeId];
      if (!node || node.remaining < node.quantityPerGather) {
        throw fail("This resource node is depleted.", nkruntime.Codes.FAILED_PRECONDITION);
      }
      const item = bundle.items.filter(function(candidate) { return candidate.id === node.itemId; })[0];
      if (!item) throw fail("Resource node references an unknown item.", nkruntime.Codes.INTERNAL);
      const currentQuantity = player.inventory[node.itemId] || 0;
      if (currentQuantity + node.quantityPerGather > item.stackLimit) {
        throw fail("Inventory stack limit reached.", nkruntime.Codes.FAILED_PRECONDITION);
      }

      const nextInventory: { [itemId: string]: number } = {};
      for (const inventoryItemId in player.inventory) {
        if (Object.prototype.hasOwnProperty.call(player.inventory, inventoryItemId)) {
          nextInventory[inventoryItemId] = player.inventory[inventoryItemId];
        }
      }
      nextInventory[node.itemId] = currentQuantity + node.quantityPerGather;

      const nextPlayer: PlayerState = {
        schemaVersion: player.schemaVersion,
        character: player.character,
        locationId: player.locationId,
        inventory: nextInventory,
        xp: player.xp,
        coins: player.coins,
        level: player.level,
        hp: player.hp,
        maxHp: player.maxHp,
        attack: player.attack,
        defense: player.defense,
        receipts: player.receipts
      };
      const nextWorld: WorldState = {
        contentVersion: world.contentVersion,
        contentHash: world.contentHash,
        nodes: {}
      };
      for (const worldNodeId in world.nodes) {
        if (Object.prototype.hasOwnProperty.call(world.nodes, worldNodeId)) {
          const oldNode = world.nodes[worldNodeId];
          nextWorld.nodes[worldNodeId] = {
            locationId: oldNode.locationId,
            remaining: worldNodeId === nodeId ? oldNode.remaining - node.quantityPerGather : oldNode.remaining,
            itemId: oldNode.itemId,
            quantityPerGather: oldNode.quantityPerGather
          };
        }
      }

      response = {
        ok: true,
        itemId: node.itemId,
        quantity: node.quantityPerGather,
        inventory: nextInventory,
        nodeRemaining: nextWorld.nodes[nodeId].remaining
      };
      nextPlayer.receipts[commandId] = response;

      return [
        {
          collection: PLAYER_COLLECTION,
          key: PLAYER_KEY,
          userId: userId,
          value: nextPlayer,
          version: playerObject.version,
          permissionRead: 1,
          permissionWrite: 0
        },
        {
          collection: WORLD_COLLECTION,
          key: key,
          userId: undefined,
          value: nextWorld,
          version: worldObject.version,
          permissionRead: 0,
          permissionWrite: 0
        }
      ];
    },
    5
  );

  if (!response) throw fail("Gather command completed without a response.", nkruntime.Codes.INTERNAL);
  return JSON.stringify(response);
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
  initializer.registerRpc("content.publish", rpcPublishContent);
  logger.info("IDLE Nakama game runtime initialized; content=%s hash=%s", activeBundle.contentVersion, activeBundle.contentHash);
};
