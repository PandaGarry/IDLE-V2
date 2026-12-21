type PlayerState = {
  schemaVersion: number;
  character: { id: string; displayName: string } | null;
  inventory: { berries: number };
  receipts: { [commandId: string]: { ok: boolean; inventory: { berries: number }; nodeRemaining: number } };
};

type WorldState = {
  contentVersion: string;
  nodes: { [nodeId: string]: { remaining: number; itemId: string; quantityPerGather: number } };
};

const PLAYER_COLLECTION = "players";
const PLAYER_KEY = "state";
const WORLD_COLLECTION = "world";
const WORLD_KEY = "nodes";
const BERRY_NODE_ID = "node.woodland.berry-patch";
const CONTENT_VERSION = "test-content-v1";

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
    schemaVersion: 1,
    character: null,
    inventory: { berries: 0 },
    receipts: {}
  };
}

function ensurePlayer(nk: nkruntime.Nakama, userId: string): PlayerState {
  const existing = readPlayer(nk, userId);
  if (existing) {
    return existing.value as PlayerState;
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
    // A concurrent first-login may have created the object. Re-read before failing.
    const raced = readPlayer(nk, userId);
    if (raced) {
      return raced.value as PlayerState;
    }
    throw error;
  }
}

function ensureWorld(nk: nkruntime.Nakama): void {
  const existing = nk.storageRead([{ collection: WORLD_COLLECTION, key: WORLD_KEY, userId: "" }]);
  if (existing.length > 0) {
    return;
  }

  const initial: WorldState = {
    contentVersion: CONTENT_VERSION,
    nodes: {
      [BERRY_NODE_ID]: { remaining: 12, itemId: "item.wild-berries", quantityPerGather: 1 }
    }
  };

  try {
    nk.storageWrite([{
      collection: WORLD_COLLECTION,
      key: WORLD_KEY,
      userId: "",
      value: initial,
      version: "*",
      permissionRead: 0,
      permissionWrite: 0
    }]);
  } catch (error) {
    // Another Nakama node may have initialized the shared fixture concurrently.
    const raced = nk.storageRead([{ collection: WORLD_COLLECTION, key: WORLD_KEY, userId: "" }]);
    if (raced.length === 0) {
      throw error;
    }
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
  return JSON.stringify({
    userId: userId,
    contentVersion: CONTENT_VERSION,
    character: state.character,
    inventory: state.inventory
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

  ensurePlayer(nk, userId);
  let resultingState: PlayerState | null = null;
  nk.storageWriteRetry(
    [{ collection: PLAYER_COLLECTION, key: PLAYER_KEY, userId: userId }],
    function(objects: nkruntime.StorageObject[]): nkruntime.StorageWriteRequest[] {
      if (objects.length === 0) {
        throw fail("Player state was not initialized.", nkruntime.Codes.FAILED_PRECONDITION);
      }
      const current = objects[0];
      const state = current.value as PlayerState;
      if (state.character) {
        resultingState = state;
        return [];
      }
      const next: PlayerState = {
        schemaVersion: state.schemaVersion,
        character: { id: "character-" + userId, displayName: displayName },
        inventory: state.inventory,
        receipts: state.receipts
      };
      resultingState = next;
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

  if (!resultingState) {
    throw fail("Character creation did not produce a state.", nkruntime.Codes.INTERNAL);
  }
  return JSON.stringify({ character: resultingState.character, inventory: resultingState.inventory });
};

const rpcGatherBerries: nkruntime.RpcFunction = function(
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
  if (nodeId !== BERRY_NODE_ID) {
    throw fail("Unknown or unavailable resource node.", nkruntime.Codes.NOT_FOUND);
  }

  ensurePlayer(nk, userId);
  ensureWorld(nk);

  let response: { ok: boolean; inventory: { berries: number }; nodeRemaining: number } | null = null;

  nk.storageWriteRetry(
    [
      { collection: PLAYER_COLLECTION, key: PLAYER_KEY, userId: userId },
      { collection: WORLD_COLLECTION, key: WORLD_KEY, userId: "" }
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
      if (!player.character) {
        throw fail("Create a character before gathering.", nkruntime.Codes.FAILED_PRECONDITION);
      }

      const world = worldObject.value as WorldState;
      const node = world.nodes[BERRY_NODE_ID];
      if (!node || node.remaining < node.quantityPerGather) {
        throw fail("This resource node is depleted.", nkruntime.Codes.FAILED_PRECONDITION);
      }

      const nextPlayer: PlayerState = {
        schemaVersion: player.schemaVersion,
        character: player.character,
        inventory: { berries: player.inventory.berries + node.quantityPerGather },
        receipts: player.receipts
      };
      const nextWorld: WorldState = {
        contentVersion: world.contentVersion,
        nodes: {}
      };
      for (const key in world.nodes) {
        if (Object.prototype.hasOwnProperty.call(world.nodes, key)) {
          const oldNode = world.nodes[key];
          nextWorld.nodes[key] = {
            remaining: key === BERRY_NODE_ID ? oldNode.remaining - node.quantityPerGather : oldNode.remaining,
            itemId: oldNode.itemId,
            quantityPerGather: oldNode.quantityPerGather
          };
        }
      }

      response = {
        ok: true,
        inventory: nextPlayer.inventory,
        nodeRemaining: nextWorld.nodes[BERRY_NODE_ID].remaining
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
          key: WORLD_KEY,
          userId: "",
          value: nextWorld,
          version: worldObject.version,
          permissionRead: 0,
          permissionWrite: 0
        }
      ];
    },
    5
  );

  if (!response) {
    throw fail("Gather command completed without a response.", nkruntime.Codes.INTERNAL);
  }
  return JSON.stringify(response);
};

function InitModule(
  _ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  initializer: nkruntime.Initializer
): void {
  ensureWorld(nk);
  initializer.registerRpc("player.bootstrap", rpcBootstrap);
  initializer.registerRpc("player.create_character", rpcCreateCharacter);
  initializer.registerRpc("world.gather_berries", rpcGatherBerries);
  logger.info("IDLE Nakama proof runtime initialized; content=%s", CONTENT_VERSION);
}

// Keep the module entrypoint visible to the Nakama runtime bundler.
!InitModule && InitModule.bind(null);
