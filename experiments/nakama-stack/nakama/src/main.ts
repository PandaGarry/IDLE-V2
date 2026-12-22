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
  worldId: string;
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

const PLAYER_COLLECTION = "players";
const PLAYER_KEY = "state";
const WORLD_COLLECTION = "world";
const CONTENT_BUNDLE_COLLECTION = "content_bundles";
const CONTENT_STATE_COLLECTION = "content_state";
const SYSTEM_USER_ID = "00000000-0000-0000-0000-000000000000";
const ACTIVE_CONTENT_KEY = "active";

function systemStorageReadKey(collection: string, key: string): nkruntime.StorageReadRequest {
  return { collection: collection, key: key } as unknown as nkruntime.StorageReadRequest;
}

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
      bundle.contentVersion.length < 3 || bundle.contentVersion.length > 80 ||
      typeof bundle.worldId !== "string" || !/^[A-Za-z0-9._-]{3,96}$/.test(bundle.worldId)) {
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
      systemStorageReadKey(CONTENT_BUNDLE_COLLECTION, bundleKey),
      systemStorageReadKey(CONTENT_STATE_COLLECTION, ACTIVE_CONTENT_KEY)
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
              userId: SYSTEM_USER_ID,
          value: bundle,
          version: "*",
          permissionRead: 0,
          permissionWrite: 0
        });
      }
      writes.push({
        collection: CONTENT_STATE_COLLECTION,
        key: ACTIVE_CONTENT_KEY,
          userId: SYSTEM_USER_ID,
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
  const active = nk.storageRead([{ collection: CONTENT_STATE_COLLECTION, key: ACTIVE_CONTENT_KEY, userId: SYSTEM_USER_ID }]);
  if (active.length === 0) installContentBundle(nk, CONTENT_BUNDLE as ContentBundle);
}

function readActiveBundle(nk: nkruntime.Nakama): ContentBundle {
  const pointers = nk.storageRead([{ collection: CONTENT_STATE_COLLECTION, key: ACTIVE_CONTENT_KEY, userId: SYSTEM_USER_ID }]);
  if (pointers.length === 0) {
    throw fail("No game content has been published.", nkruntime.Codes.FAILED_PRECONDITION);
  }
  const pointer = pointers[0].value;
  const bundles = nk.storageRead([{
    collection: CONTENT_BUNDLE_COLLECTION,
    key: "bundle-" + pointer.contentHash,
    userId: SYSTEM_USER_ID
  }]);
  if (bundles.length === 0) {
    throw fail("The active content bundle is missing.", nkruntime.Codes.INTERNAL);
  }
  return bundles[0].value as ContentBundle;
}

function worldStorageKey(bundle: ContentBundle): string {
  return "world-" + bundle.worldId;
}

function ensureWorld(nk: nkruntime.Nakama, bundle: ContentBundle): void {
  const key = worldStorageKey(bundle);
  nk.storageWriteRetry(
    [systemStorageReadKey(WORLD_COLLECTION, key)],
    function(objects: nkruntime.StorageObject[]): nkruntime.StorageWriteRequest[] {
      const existing = objects.length > 0 ? objects[0] : null;
      const previous = existing ? existing.value as WorldState : null;
      const nextNodes: WorldState["nodes"] = {};

      for (let i = 0; i < bundle.locations.length; i++) {
        const location = bundle.locations[i];
        for (let j = 0; j < location.resourceNodes.length; j++) {
          const definition = location.resourceNodes[j];
          const prior = previous && previous.nodes ? previous.nodes[definition.id] : null;
          const canPreserve = !!prior && prior.itemId === definition.itemId;
          nextNodes[definition.id] = {
            locationId: location.id,
            remaining: canPreserve
              ? Math.min(Math.max(0, prior!.remaining), definition.initialRemaining)
              : definition.initialRemaining,
            itemId: definition.itemId,
            quantityPerGather: definition.quantityPerGather
          };
        }
      }

      const nextWorld: WorldState = {
        contentVersion: bundle.contentVersion,
        contentHash: bundle.contentHash,
        nodes: nextNodes
      };
      if (previous && JSON.stringify(previous) === JSON.stringify(nextWorld)) return [];

      return [{
        collection: WORLD_COLLECTION,
        key: key,
          userId: SYSTEM_USER_ID,
          value: nextWorld,
        version: existing ? existing.version : "*",
        permissionRead: 0,
        permissionWrite: 0
      }];
    },
    5
  );
}

const rpcBootstrap: nkruntime.RpcFunction = function(
  ctx: nkruntime.Context,
  _logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  _payload: string
): string {
  const userId = requireUser(ctx);
  const input = parsePayload(_payload);
  validateFeaturePayload(input, []);
  ensureInitialContent(nk);
  const state = ensurePlayer(nk, userId);
  const bundle = readActiveBundle(nk);
  ensureWorld(nk, bundle);
  const worldObjects = nk.storageRead([{ collection: WORLD_COLLECTION, key: worldStorageKey(bundle), userId: SYSTEM_USER_ID }]);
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
  validateFeaturePayload(input, ["displayName"]);
  const displayName = typeof input.displayName === "string" ? input.displayName.trim() : "";
  if (displayName.length < 2 || displayName.length > 24 || /[\u0000-\u001f\u007f]/.test(displayName)) {
    throw fail("Character name must contain 2–24 visible characters.", nkruntime.Codes.INVALID_ARGUMENT);
  }

  ensureInitialContent(nk);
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

  if (!forcedAction) {
    for (const key in input) {
      if (Object.prototype.hasOwnProperty.call(input, key) &&
          key !== "commandId" && key !== "action" && key !== "payload") {
        throw fail("Unexpected command envelope field: " + key, nkruntime.Codes.INVALID_ARGUMENT);
      }
    }
  }

  if (!/^[A-Za-z0-9_-]{8,80}$/.test(commandId)) {
    throw fail("A unique commandId (8–80 safe characters) is required.", nkruntime.Codes.INVALID_ARGUMENT);
  }
  if (!action || action.length > 80 || !commandPayload || typeof commandPayload !== "object" || Array.isArray(commandPayload)) {
    throw fail("A valid gameplay action and object payload are required.", nkruntime.Codes.INVALID_ARGUMENT);
  }

  ensureInitialContent(nk);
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
      systemStorageReadKey(WORLD_COLLECTION, worldKey),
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
              userId: SYSTEM_USER_ID,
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
  ensureWorld(nk, bundle);
  return JSON.stringify({
    ok: true,
    contentVersion: bundle.contentVersion,
    contentHash: bundle.contentHash
  });
};

let InitModule: nkruntime.InitModule = function(
  _ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  _nk: nkruntime.Nakama,
  initializer: nkruntime.Initializer
): void {
  initializer.registerRpc("game.bootstrap", rpcBootstrap);
  initializer.registerRpc("player.create_character", rpcCreateCharacter);
  initializer.registerRpc("world.gather", rpcGather);
  initializer.registerRpc("game.execute", rpcGameExecute);
  initializer.registerRpc("content.publish", rpcPublishContent);
  logger.info("IDLE Nakama game runtime initialized; content bootstrap is lazy and versioned.");
};
