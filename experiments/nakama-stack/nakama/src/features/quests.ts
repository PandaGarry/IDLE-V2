const handleQuestAccept: FeatureHandler = function(
  player: PlayerState,
  _world: WorldState,
  bundle: ContentBundle,
  payload: { [key: string]: any },
  _commandId: string
): FeatureResult {
  validateFeaturePayload(payload, ["questId"]);
  const questId = typeof payload.questId === "string" ? payload.questId : "";
  const definition = bundle.quests.filter(function(quest) { return quest.id === questId; })[0];
  if (!definition) throw fail("Unknown quest.", nkruntime.Codes.NOT_FOUND);
  if (player.combat) throw fail("Cannot accept a quest during combat.", nkruntime.Codes.FAILED_PRECONDITION);
  if (player.quests[questId]) throw fail("Quest has already been accepted or claimed.", nkruntime.Codes.ALREADY_EXISTS);

  const next = cloneFeaturePlayer(player);
  next.quests[questId] = { status: "accepted", progress: {} };
  return {
    player: next,
    response: { ok: true, questId: questId, status: "accepted", quests: next.quests }
  };
};

const handleQuestClaim: FeatureHandler = function(
  player: PlayerState,
  _world: WorldState,
  bundle: ContentBundle,
  payload: { [key: string]: any },
  _commandId: string
): FeatureResult {
  validateFeaturePayload(payload, ["questId"]);
  const questId = typeof payload.questId === "string" ? payload.questId : "";
  const definition = bundle.quests.filter(function(quest) { return quest.id === questId; })[0];
  const state = player.quests[questId];
  if (!definition || !state) throw fail("Quest is not active.", nkruntime.Codes.FAILED_PRECONDITION);
  if (player.combat) throw fail("Cannot claim a quest during combat.", nkruntime.Codes.FAILED_PRECONDITION);
  if (state.status !== "accepted") throw fail("Quest has already been claimed.", nkruntime.Codes.ALREADY_EXISTS);

  for (let i = 0; i < definition.objectives.length; i++) {
    const objective = definition.objectives[i];
    if ((state.progress[objective.itemId] || 0) < objective.quantity) {
      throw fail("Quest objectives are not complete.", nkruntime.Codes.FAILED_PRECONDITION);
    }
  }

  const next = cloneFeaturePlayer(player);
  next.quests[questId].status = "claimed";
  next.coins += definition.rewards.coins;
  grantFeatureXp(next, definition.rewards.xp);
  const rewardItems = definition.rewards.items || [];
  for (let i = 0; i < rewardItems.length; i++) {
    addFeatureItem(next, bundle, rewardItems[i].itemId, rewardItems[i].quantity);
  }

  return {
    player: next,
    response: {
      ok: true,
      questId: questId,
      status: "claimed",
      rewards: definition.rewards,
      progression: { level: next.level, xp: next.xp, coins: next.coins },
      quests: next.quests
    }
  };
};
