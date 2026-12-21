const handleItemUse: FeatureHandler = function(
  player: PlayerState,
  _world: WorldState,
  bundle: ContentBundle,
  payload: { [key: string]: any },
  _commandId: string
): FeatureResult {
  validateFeaturePayload(payload, ["itemId"]);
  const itemId = typeof payload.itemId === "string" ? payload.itemId : "";
  const item = findFeatureItem(bundle, itemId);
  if (!item || item.kind !== "consumable" || !item.effect || item.effect.type !== "heal") {
    throw fail("This item cannot be used.", nkruntime.Codes.FAILED_PRECONDITION);
  }
  if (player.combat) throw fail("Cannot use an item during this combat proof.", nkruntime.Codes.FAILED_PRECONDITION);
  if ((player.inventory[itemId] || 0) < 1) throw fail("Item is not in the inventory.", nkruntime.Codes.FAILED_PRECONDITION);
  if (player.hp >= player.maxHp) throw fail("Health is already full.", nkruntime.Codes.FAILED_PRECONDITION);

  const next = cloneFeaturePlayer(player);
  removeFeatureItem(next, itemId, 1);
  const healed = Math.min(item.effect.amount, next.maxHp - next.hp);
  next.hp += healed;
  return {
    player: next,
    response: { ok: true, itemId: itemId, healed: healed, hp: next.hp, inventory: next.inventory }
  };
};

const handleRest: FeatureHandler = function(
  player: PlayerState,
  _world: WorldState,
  _bundle: ContentBundle,
  _payload: { [key: string]: any },
  _commandId: string
): FeatureResult {
  validateFeaturePayload(_payload, []);
  if (player.combat) throw fail("Cannot rest during combat.", nkruntime.Codes.FAILED_PRECONDITION);
  if (player.hp >= player.maxHp) throw fail("Health is already full.", nkruntime.Codes.FAILED_PRECONDITION);
  const next = cloneFeaturePlayer(player);
  const healed = Math.min(5, next.maxHp - next.hp);
  next.hp += healed;
  return { player: next, response: { ok: true, healed: healed, hp: next.hp, maxHp: next.maxHp } };
};
