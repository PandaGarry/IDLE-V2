const handleTravel: FeatureHandler = function(
  player: PlayerState,
  _world: WorldState,
  bundle: ContentBundle,
  payload: { [key: string]: any },
  _commandId: string
): FeatureResult {
  validateFeaturePayload(payload, ["locationId"]);
  const targetId = typeof payload.locationId === "string" ? payload.locationId : "";
  const current = bundle.locations.filter(function(location) { return location.id === player.locationId; })[0];
  const target = bundle.locations.filter(function(location) { return location.id === targetId; })[0];
  if (!current || !target) throw fail("Unknown current or target location.", nkruntime.Codes.NOT_FOUND);
  if (current.id === target.id) throw fail("Already at this location.", nkruntime.Codes.FAILED_PRECONDITION);
  if (current.connections.indexOf(target.id) < 0) {
    throw fail("The target location is not connected to the current location.", nkruntime.Codes.FAILED_PRECONDITION);
  }
  if (player.combat) throw fail("Cannot travel while combat is active.", nkruntime.Codes.FAILED_PRECONDITION);

  const next = cloneFeaturePlayer(player);
  next.locationId = target.id;
  return {
    player: next,
    response: { ok: true, locationId: target.id, locationNameKey: target.nameKey }
  };
};
