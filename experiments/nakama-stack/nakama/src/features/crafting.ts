const handleCraft: FeatureHandler = function(
  player: PlayerState,
  _world: WorldState,
  bundle: ContentBundle,
  payload: { [key: string]: any },
  _commandId: string
): FeatureResult {
  validateFeaturePayload(payload, ["recipeId"]);
  const recipeId = typeof payload.recipeId === "string" ? payload.recipeId : "";
  const recipe = bundle.recipes.filter(function(candidate) { return candidate.id === recipeId; })[0];
  if (!recipe) throw fail("Unknown crafting recipe.", nkruntime.Codes.NOT_FOUND);
  if (player.combat) throw fail("Cannot craft while combat is active.", nkruntime.Codes.FAILED_PRECONDITION);
  if (recipe.requiredLevel && player.level < recipe.requiredLevel) {
    throw fail("Character level is too low for this recipe.", nkruntime.Codes.FAILED_PRECONDITION);
  }

  const next = cloneFeaturePlayer(player);
  for (let i = 0; i < recipe.ingredients.length; i++) {
    const ingredient = recipe.ingredients[i];
    if ((next.inventory[ingredient.itemId] || 0) < ingredient.quantity) {
      throw fail("Missing crafting ingredient: " + ingredient.itemId, nkruntime.Codes.FAILED_PRECONDITION);
    }
  }
  for (let i = 0; i < recipe.ingredients.length; i++) {
    removeFeatureItem(next, recipe.ingredients[i].itemId, recipe.ingredients[i].quantity);
  }
  for (let i = 0; i < recipe.outputs.length; i++) {
    addFeatureItem(next, bundle, recipe.outputs[i].itemId, recipe.outputs[i].quantity);
  }

  return {
    player: next,
    response: { ok: true, recipeId: recipe.id, inventory: next.inventory }
  };
};
