const handleCombatStart: FeatureHandler = function(
  player: PlayerState,
  _world: WorldState,
  bundle: ContentBundle,
  payload: { [key: string]: any },
  commandId: string
): FeatureResult {
  validateFeaturePayload(payload, ["enemyId"]);
  const enemyId = typeof payload.enemyId === "string" ? payload.enemyId : "";
  const enemy = bundle.enemies.filter(function(candidate) { return candidate.id === enemyId; })[0];
  if (!enemy) throw fail("Unknown enemy.", nkruntime.Codes.NOT_FOUND);
  if (player.combat) throw fail("A combat encounter is already active.", nkruntime.Codes.FAILED_PRECONDITION);
  if (enemy.locationId !== player.locationId) {
    throw fail("This enemy is not present in the current location.", nkruntime.Codes.FAILED_PRECONDITION);
  }

  const next = cloneFeaturePlayer(player);
  next.combat = { enemyId: enemy.id, enemyHp: enemy.maxHp, startedByCommandId: commandId };
  return {
    player: next,
    response: { ok: true, enemyId: enemy.id, enemyHp: enemy.maxHp, playerHp: next.hp }
  };
};

const handleCombatAttack: FeatureHandler = function(
  player: PlayerState,
  _world: WorldState,
  bundle: ContentBundle,
  _payload: { [key: string]: any },
  _commandId: string
): FeatureResult {
  validateFeaturePayload(_payload, []);
  if (!player.combat) throw fail("There is no active combat encounter.", nkruntime.Codes.FAILED_PRECONDITION);
  const enemy = bundle.enemies.filter(function(candidate) { return candidate.id === player.combat!.enemyId; })[0];
  if (!enemy) throw fail("Active enemy is missing from the content bundle.", nkruntime.Codes.INTERNAL);

  const next = cloneFeaturePlayer(player);
  const dealt = Math.max(1, next.attack - enemy.defense);
  const enemyHp = Math.max(0, next.combat!.enemyHp - dealt);
  if (enemyHp === 0) {
    next.combat = null;
    next.coins += enemy.rewards.coins;
    grantFeatureXp(next, enemy.rewards.xp);
    const drops = enemy.rewards.items || [];
    for (let i = 0; i < drops.length; i++) addFeatureItem(next, bundle, drops[i].itemId, drops[i].quantity);
    return {
      player: next,
      response: {
        ok: true,
        victory: true,
        enemyId: enemy.id,
        damage: dealt,
        rewards: enemy.rewards,
        progression: { level: next.level, xp: next.xp, coins: next.coins },
        hp: next.hp
      }
    };
  }

  const received = Math.max(1, enemy.attack - next.defense);
  next.hp = Math.max(0, next.hp - received);
  if (next.hp === 0) {
    next.hp = 1;
    next.combat = null;
    return {
      player: next,
      response: { ok: true, victory: false, defeated: true, enemyId: enemy.id, damage: dealt, received, hp: next.hp }
    };
  }

  next.combat = {
    enemyId: enemy.id,
    enemyHp: enemyHp,
    startedByCommandId: player.combat.startedByCommandId
  };
  return {
    player: next,
    response: { ok: true, victory: false, enemyId: enemy.id, damage: dealt, enemyHp: enemyHp, received, hp: next.hp }
  };
};
