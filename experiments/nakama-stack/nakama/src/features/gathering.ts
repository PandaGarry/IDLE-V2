const handleGather: FeatureHandler = function(
  player: PlayerState,
  world: WorldState,
  bundle: ContentBundle,
  payload: { [key: string]: any },
  _commandId: string
): FeatureResult {
  validateFeaturePayload(payload, ["nodeId"]);
  const nodeId = typeof payload.nodeId === "string" ? payload.nodeId : "";
  if (!nodeId || nodeId.length > 96) throw fail("A valid resource node ID is required.", nkruntime.Codes.INVALID_ARGUMENT);

  let nodeDefinition: any = null;
  for (let i = 0; i < bundle.locations.length; i++) {
    const location = bundle.locations[i];
    for (let j = 0; j < location.resourceNodes.length; j++) {
      if (location.resourceNodes[j].id === nodeId) {
        nodeDefinition = { locationId: location.id, node: location.resourceNodes[j] };
      }
    }
  }
  if (!nodeDefinition) throw fail("Unknown resource node.", nkruntime.Codes.NOT_FOUND);
  if (player.locationId !== nodeDefinition.locationId) {
    throw fail("Travel to the resource node's location before gathering.", nkruntime.Codes.FAILED_PRECONDITION);
  }

  const currentNode = world.nodes[nodeId];
  if (!currentNode || currentNode.remaining < currentNode.quantityPerGather) {
    throw fail("This resource node is depleted.", nkruntime.Codes.FAILED_PRECONDITION);
  }

  const nextPlayer = cloneFeaturePlayer(player);
  addFeatureItem(nextPlayer, bundle, currentNode.itemId, currentNode.quantityPerGather);
  updateFeatureQuestProgress(nextPlayer, currentNode.itemId, currentNode.quantityPerGather, bundle);

  const nextWorld = cloneFeatureWorld(world);
  nextWorld.nodes[nodeId].remaining -= currentNode.quantityPerGather;

  return {
    player: nextPlayer,
    world: nextWorld,
    worldChanged: true,
    response: {
      ok: true,
      itemId: currentNode.itemId,
      quantity: currentNode.quantityPerGather,
      inventory: nextPlayer.inventory,
      nodeRemaining: nextWorld.nodes[nodeId].remaining,
      quests: nextPlayer.quests
    }
  };
};
