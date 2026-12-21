function validateFeaturePayload(payload: { [key: string]: any }, requiredKeys: string[]): void {
  for (const key in payload) {
    if (Object.prototype.hasOwnProperty.call(payload, key) && requiredKeys.indexOf(key) < 0) {
      throw fail("Unexpected gameplay payload field: " + key, nkruntime.Codes.INVALID_ARGUMENT);
    }
  }
  for (let i = 0; i < requiredKeys.length; i++) {
    if (!Object.prototype.hasOwnProperty.call(payload, requiredKeys[i])) {
      throw fail("Missing gameplay payload field: " + requiredKeys[i], nkruntime.Codes.INVALID_ARGUMENT);
    }
  }
}

function cloneFeaturePlayer(player: PlayerState): PlayerState {
  const inventory: { [itemId: string]: number } = {};
  for (const itemId in player.inventory) {
    if (Object.prototype.hasOwnProperty.call(player.inventory, itemId)) inventory[itemId] = player.inventory[itemId];
  }
  const quests: { [questId: string]: { status: string; progress: { [itemId: string]: number } } } = {};
  for (const questId in player.quests) {
    if (Object.prototype.hasOwnProperty.call(player.quests, questId)) {
      const source = player.quests[questId];
      const progress: { [itemId: string]: number } = {};
      for (const itemId in source.progress) {
        if (Object.prototype.hasOwnProperty.call(source.progress, itemId)) progress[itemId] = source.progress[itemId];
      }
      quests[questId] = { status: source.status, progress: progress };
    }
  }
  return {
    schemaVersion: player.schemaVersion,
    character: player.character,
    locationId: player.locationId,
    inventory: inventory,
    xp: player.xp,
    coins: player.coins,
    level: player.level,
    hp: player.hp,
    maxHp: player.maxHp,
    attack: player.attack,
    defense: player.defense,
    quests: quests,
    combat: player.combat ? {
      enemyId: player.combat.enemyId,
      enemyHp: player.combat.enemyHp,
      startedByCommandId: player.combat.startedByCommandId
    } : null,
    receipts: player.receipts || {}
  };
}

function cloneFeatureWorld(world: WorldState): WorldState {
  const nodes: WorldState["nodes"] = {};
  for (const nodeId in world.nodes) {
    if (Object.prototype.hasOwnProperty.call(world.nodes, nodeId)) {
      const node = world.nodes[nodeId];
      nodes[nodeId] = {
        locationId: node.locationId,
        remaining: node.remaining,
        itemId: node.itemId,
        quantityPerGather: node.quantityPerGather
      };
    }
  }
  return { contentVersion: world.contentVersion, contentHash: world.contentHash, nodes: nodes };
}

function findFeatureItem(bundle: ContentBundle, itemId: string): any {
  return bundle.items.filter(function(item) { return item.id === itemId; })[0] || null;
}

function addFeatureItem(player: PlayerState, bundle: ContentBundle, itemId: string, quantity: number): void {
  const item = findFeatureItem(bundle, itemId);
  if (!item || !isFinite(quantity) || quantity < 1 || Math.floor(quantity) !== quantity) {
    throw fail("Invalid item reward.", nkruntime.Codes.INVALID_ARGUMENT);
  }
  const current = player.inventory[itemId] || 0;
  if (current + quantity > item.stackLimit) {
    throw fail("Inventory stack limit reached for " + itemId + ".", nkruntime.Codes.FAILED_PRECONDITION);
  }
  player.inventory[itemId] = current + quantity;
}

function removeFeatureItem(player: PlayerState, itemId: string, quantity: number): void {
  const current = player.inventory[itemId] || 0;
  if (!isFinite(quantity) || quantity < 1 || Math.floor(quantity) !== quantity || current < quantity) {
    throw fail("Insufficient inventory quantity for " + itemId + ".", nkruntime.Codes.FAILED_PRECONDITION);
  }
  const remaining = current - quantity;
  if (remaining === 0) delete player.inventory[itemId];
  else player.inventory[itemId] = remaining;
}

function grantFeatureXp(player: PlayerState, amount: number): void {
  if (!isFinite(amount) || amount < 0 || Math.floor(amount) !== amount) {
    throw fail("Invalid experience reward.", nkruntime.Codes.INVALID_ARGUMENT);
  }
  player.xp += amount;
  while (player.level < 100 && player.xp >= player.level * 100) {
    player.xp -= player.level * 100;
    player.level += 1;
    player.maxHp += 2;
    player.hp = Math.min(player.maxHp, player.hp + 2);
    if (player.level % 3 === 0) player.attack += 1;
  }
}

function updateFeatureQuestProgress(player: PlayerState, itemId: string, quantity: number, bundle: ContentBundle): void {
  for (const questId in player.quests) {
    if (!Object.prototype.hasOwnProperty.call(player.quests, questId)) continue;
    const state = player.quests[questId];
    if (state.status !== "accepted") continue;
    const definition = bundle.quests.filter(function(quest) { return quest.id === questId; })[0];
    if (!definition) continue;
    for (let i = 0; i < definition.objectives.length; i++) {
      const objective = definition.objectives[i];
      if (objective.type === "collect" && objective.itemId === itemId) {
        state.progress[itemId] = Math.min(objective.quantity, (state.progress[itemId] || 0) + quantity);
      }
    }
  }
}
