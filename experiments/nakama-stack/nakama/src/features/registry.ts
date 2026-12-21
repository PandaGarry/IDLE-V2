const FEATURE_COMMANDS: { [action: string]: FeatureHandler } = {
  "world.travel": handleTravel,
  "world.gather": handleGather,
  "crafting.craft": handleCraft,
  "quests.accept": handleQuestAccept,
  "quests.claim": handleQuestClaim,
  "combat.start": handleCombatStart,
  "combat.attack": handleCombatAttack,
  "items.use": handleItemUse,
  "player.rest": handleRest
};
