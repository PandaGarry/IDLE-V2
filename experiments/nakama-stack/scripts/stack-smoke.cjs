const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { compileContentBundle } = require("../shared/content-compiler.cjs");

const nakamaUrl = process.env.NAKAMA_URL || "http://nakama:7350";
const cmsUrl = process.env.CMS_URL || "http://127.0.0.1:3000";
const serverKey = process.env.NAKAMA_SERVER_KEY;
const httpKey = process.env.NAKAMA_HTTP_KEY;
const stateDir = process.env.SMOKE_STATE_DIR || "/app/smoke-state";
const statePath = path.join(stateDir, "state.json");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function readJson(response, label) {
  const body = await response.text();
  let parsed;
  try { parsed = JSON.parse(body); } catch (_error) {
    throw new Error(label + " returned non-JSON HTTP " + response.status + ": " + body.slice(0, 1000));
  }
  if (!response.ok) throw new Error(label + " failed HTTP " + response.status + ": " + body.slice(0, 2000));
  return parsed;
}

async function nakamaAuth(email, password, create) {
  assert(serverKey, "NAKAMA_SERVER_KEY is missing.");
  const query = create ? "?create=true" : "";
  const response = await fetch(nakamaUrl + "/v2/account/authenticate/email" + query, {
    method: "POST",
    headers: {
      "Authorization": "Basic " + Buffer.from(serverKey + ":").toString("base64"),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ email, password, username: "proof-" + email.split("@")[0] })
  });
  const result = await readJson(response, "Nakama email authentication");
  assert(typeof result.token === "string" && result.token.length > 20, "Nakama did not return a session token.");
  return result.token;
}

async function rpc(id, token, payload) {
  const response = await fetch(nakamaUrl + "/v2/rpc/" + encodeURIComponent(id), {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + token,
      "Content-Type": "application/json"
    },
    body: payload === undefined ? "" : JSON.stringify(JSON.stringify(payload))
  });
  const result = await readJson(response, "Nakama RPC " + id);
  if (typeof result.payload === "string") {
    try { return JSON.parse(result.payload); } catch (_error) { return result.payload; }
  }
  return result.payload;
}

async function expectRpcFailure(id, token, payload, label) {
  let failed = false;
  try {
    await rpc(id, token, payload);
  } catch (error) {
    const message = String(error && error.message ? error.message : error);
    if (!message.includes("failed HTTP")) throw error;
    failed = true;
  }
  assert(failed, label + " unexpectedly succeeded.");
}

async function initialSmoke() {
  assert(httpKey, "NAKAMA_HTTP_KEY is missing.");
  const fixturePath = path.resolve(__dirname, "../content/test-content.json");
  const schemaPath = path.resolve(__dirname, "../contracts/content-bundle.schema.json");
  const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
  const schema = JSON.parse(fs.readFileSync(schemaPath, "utf8"));
  fixture.contentVersion = "test-ethelia-slice-002";
  const compiled = compileContentBundle(fixture, schema);

  const tamperedBundle = JSON.parse(JSON.stringify(compiled.bundle));
  tamperedBundle.texts.en["location.forest-edge.name"] = "Tampered after compilation";
  const tamperResponse = await fetch(nakamaUrl + "/v2/rpc/content.publish?http_key=" + encodeURIComponent(httpKey), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(JSON.stringify(tamperedBundle))
  });
  const tamperBody = await tamperResponse.json();
  assert(
    !tamperResponse.ok && String(tamperBody.message || tamperBody.error || "").includes("SHA-256"),
    "Nakama did not reject the modified bundle specifically because its canonical SHA-256 hash was invalid."
  );

  const cmsEmail = "stack-admin-" + crypto.randomUUID() + "@example.test";
  const cmsPassword = "CmsProof!" + crypto.randomUUID();
  const registerResponse = await fetch(cmsUrl + "/api/users/first-register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: cmsEmail,
      password: cmsPassword,
      "confirm-password": cmsPassword
    })
  });
  const registered = await readJson(registerResponse, "Payload first administrator registration");
  assert(registered.token, "Payload first-register did not return an auth token.");

  const createResponse = await fetch(cmsUrl + "/api/game-content", {
    method: "POST",
    headers: {
      "Authorization": "JWT " + registered.token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      contentVersion: compiled.bundle.contentVersion,
      bundle: fixture,
      publicationState: "draft"
    })
  });
  const created = await readJson(createResponse, "Payload game-content creation");
  const document = created.doc || created;
  assert(document.id !== undefined && document.id !== null, "Payload did not return the content document ID.");

  const publishResponse = await fetch(cmsUrl + "/api/game-content/" + encodeURIComponent(document.id) + "/publish", {
    method: "POST",
    headers: { "Authorization": "JWT " + registered.token }
  });
  const published = await readJson(publishResponse, "Payload-to-Nakama publish endpoint");
  assert(published.ok === true, "Payload did not confirm successful Nakama publication.");
  assert(published.contentHash === compiled.contentHash, "Payload and shared compiler content hashes differ.");

  const nakamaEmail = "nakama-player-" + crypto.randomUUID() + "@example.test";
  const nakamaPassword = "NakamaProof!" + crypto.randomUUID();
  const token = await nakamaAuth(nakamaEmail, nakamaPassword, true);
  const bootstrap = await rpc("game.bootstrap", token);
  assert(bootstrap.contentVersion === compiled.bundle.contentVersion, "Nakama did not activate the CMS-published version.");
  assert(bootstrap.contentHash === compiled.contentHash, "Nakama active content hash differs from CMS.");
  assert(bootstrap.content && bootstrap.content.locations.length === 2, "Nakama did not return the published content projection.");

  await expectRpcFailure("game.bootstrap", token, {
    accountId: "forged-account",
    characterId: "forged-character"
  }, "Bootstrap request with client-supplied identity fields");

  const playerName = "Stack Tester";
  await expectRpcFailure("player.create_character", token, {
    displayName: playerName,
    characterId: "forged-character"
  }, "Character creation with a client-supplied character ID");
  await rpc("player.create_character", token, { displayName: playerName });

  const execute = async (action, commandPayload, commandId) => rpc("game.execute", token, {
    commandId: commandId || crypto.randomUUID().replace(/-/g, ""),
    action,
    payload: commandPayload || {}
  });

  await expectRpcFailure("game.execute", token, {
    commandId: crypto.randomUUID().replace(/-/g, ""),
    action: "world.gather",
    payload: { nodeId: "node.berry-patch", quantity: 999 }
  }, "Gameplay payload with an unexpected reward field");
  await expectRpcFailure("game.execute", token, {
    commandId: crypto.randomUUID().replace(/-/g, ""),
    action: "world.travel",
    payload: { locationId: "location.old-road" },
    reward: 999
  }, "Gameplay envelope with an unexpected root field");
  await expectRpcFailure("game.execute", token, {
    commandId: crypto.randomUUID().replace(/-/g, ""),
    action: "world.travel",
    payload: { locationId: "location.not-published" }
  }, "Travel to an unpublished location");
  await expectRpcFailure("game.execute", token, {
    commandId: crypto.randomUUID().replace(/-/g, ""),
    action: "quests.claim",
    payload: { questId: "quest.first-supplies" }
  }, "Claiming a quest before accepting/completing it");
  await expectRpcFailure("game.execute", token, {
    commandId: crypto.randomUUID().replace(/-/g, ""),
    action: "quests.claim",
    payload: { questId: "quest.first-supplies", coins: 999 }
  }, "Quest claim payload with a forged reward field");
  await expectRpcFailure("game.execute", token, {
    commandId: crypto.randomUUID().replace(/-/g, ""),
    action: "crafting.craft",
    payload: { recipeId: "recipe.field-tonic" }
  }, "Crafting without ingredients");

  await execute("quests.accept", { questId: "quest.first-supplies" });

  const duplicateCommandId = crypto.randomUUID().replace(/-/g, "");
  const forged = {
    commandId: duplicateCommandId,
    nodeId: "node.berry-patch",
    quantity: 999,
    itemId: "item.forged"
  };
  const gathered = await rpc("world.gather", token, forged);
  assert(gathered.inventory["item.wild-berries"] === 1, "Server did not calculate the authoritative one-berry reward.");
  assert(gathered.nodeRemaining === 11, "Server resource node state is incorrect after gathering.");

  const retried = await rpc("world.gather", token, forged);
  assert(retried.inventory["item.wild-berries"] === 1, "Duplicate command changed the inventory.");
  assert(retried.nodeRemaining === 11, "Duplicate command consumed the resource node twice.");
  await expectRpcFailure("world.gather", token, {
    commandId: duplicateCommandId,
    nodeId: "node.bitter-herb-patch"
  }, "Reusing an idempotency key with a different command payload");

  for (let i = 0; i < 3; i++) await execute("world.gather", { nodeId: "node.berry-patch" });
  for (let i = 0; i < 3; i++) await execute("world.gather", { nodeId: "node.bitter-herb-patch" });
  const questReward = await execute("quests.claim", { questId: "quest.first-supplies" });
  assert(questReward.status === "claimed", "Quest did not reach its claimed state.");

  await execute("crafting.craft", { recipeId: "recipe.field-tonic" });
  await execute("world.travel", { locationId: "location.old-road" });
  await execute("world.travel", { locationId: "location.forest-edge" });
  await execute("combat.start", { enemyId: "enemy.forest-wolf" });
  let combatResult = null;
  for (let i = 0; i < 5; i++) combatResult = await execute("combat.attack", {});
  assert(combatResult && combatResult.victory === true, "Server-authoritative combat did not resolve the wolf encounter.");
  const tonic = await execute("items.use", { itemId: "item.field-tonic" });
  assert(tonic.hp === 20, "Consumable healing did not restore the expected health.");

  const after = await rpc("game.bootstrap", token);
  assert(after.character && after.character.displayName === playerName, "Character did not persist after command execution.");
  assert(after.inventory["item.wild-berries"] === 2, "Gathering/crafting inventory result is incorrect.");
  assert(after.inventory["item.bitter-herb"] === 2, "Herb gathering/crafting inventory result is incorrect.");
  assert(after.inventory["item.field-tonic"] === undefined, "Consumed tonic remains in inventory.");
  assert(after.quests["quest.first-supplies"].status === "claimed", "Quest state did not persist.");
  assert(after.combat === null, "Combat state was not cleared after victory.");
  assert(after.progression.xp === 45 && after.progression.coins === 16, "Quest/combat rewards were not applied correctly.");

  // Publish a second version while Nakama is running. Existing player state must survive
  // the active-content pointer change; the new content hash receives its own world state.
  const nextFixture = JSON.parse(JSON.stringify(fixture));
  nextFixture.contentVersion = "test-ethelia-slice-003";
  nextFixture.texts.ru["location.forest-edge.name"] = "Шепчущая поляна · обновлённая версия";
  const nextCompiled = compileContentBundle(nextFixture, schema);
  assert(nextCompiled.contentHash !== compiled.contentHash, "Changing content version/text did not change the canonical content hash.");
  const nextCreateResponse = await fetch(cmsUrl + "/api/game-content", {
    method: "POST",
    headers: {
      "Authorization": "JWT " + registered.token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      contentVersion: nextCompiled.bundle.contentVersion,
      bundle: nextFixture,
      publicationState: "draft"
    })
  });
  const nextCreated = await readJson(nextCreateResponse, "Payload second game-content creation");
  const nextDocument = nextCreated.doc || nextCreated;
  assert(nextDocument.id !== undefined && nextDocument.id !== null, "Payload did not return the second content document ID.");

  const nextPublishResponse = await fetch(cmsUrl + "/api/game-content/" + encodeURIComponent(nextDocument.id) + "/publish", {
    method: "POST",
    headers: { "Authorization": "JWT " + registered.token }
  });
  const nextPublished = await readJson(nextPublishResponse, "Payload second content publication");
  assert(nextPublished.ok === true && nextPublished.contentHash === nextCompiled.contentHash, "Second content version was not published with its compiled hash.");

  const afterContentUpdate = await rpc("game.bootstrap", token);
  assert(afterContentUpdate.contentVersion === nextCompiled.bundle.contentVersion, "Nakama did not switch to the second CMS content version.");
  assert(afterContentUpdate.contentHash === nextCompiled.contentHash, "Nakama second content hash differs from the CMS compiler.");
  assert(afterContentUpdate.character && afterContentUpdate.character.displayName === playerName, "Character was lost during active content update.");
  assert(afterContentUpdate.inventory["item.wild-berries"] === 2 && afterContentUpdate.inventory["item.bitter-herb"] === 2, "Inventory changed during active content update.");
  assert(afterContentUpdate.quests["quest.first-supplies"].status === "claimed", "Quest state changed during active content update.");
  assert(afterContentUpdate.world.nodes["node.berry-patch"].remaining === 8, "Content-only update reset the existing shared berry-node state.");
  assert(afterContentUpdate.world.nodes["node.bitter-herb-patch"].remaining === 5, "Content-only update reset the existing shared herb-node state.");

  // A second independent account gathers from the same shared world node at the same time.
  // Both player inventories and the shared world aggregate must commit without lost updates.
  const secondEmail = "nakama-player-" + crypto.randomUUID() + "@example.test";
  const secondPassword = "NakamaProof!" + crypto.randomUUID();
  const secondToken = await nakamaAuth(secondEmail, secondPassword, true);
  await rpc("player.create_character", secondToken, { displayName: "Second Tester" });

  const firstGather = execute("world.gather", { nodeId: "node.berry-patch" });
  const secondGather = rpc("game.execute", secondToken, {
    commandId: crypto.randomUUID().replace(/-/g, ""),
    action: "world.gather",
    payload: { nodeId: "node.berry-patch" }
  });
  await Promise.all([firstGather, secondGather]);

  const [firstPlayerAfterSharedGather, secondPlayerAfterSharedGather] = await Promise.all([
    rpc("game.bootstrap", token),
    rpc("game.bootstrap", secondToken)
  ]);
  assert(firstPlayerAfterSharedGather.inventory["item.wild-berries"] === 3, "First player did not receive exactly one shared-world gather reward.");
  assert(secondPlayerAfterSharedGather.inventory["item.wild-berries"] === 1, "Second player did not receive exactly one shared-world gather reward.");
  assert(firstPlayerAfterSharedGather.world.nodes["node.berry-patch"].remaining === 6, "Concurrent gathers lost a shared resource-node update.");
  assert(secondPlayerAfterSharedGather.world.nodes["node.berry-patch"].remaining === 6, "Both players did not observe the same authoritative shared world state.");

  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify({
    nakamaEmail,
    nakamaPassword,
    playerName,
    secondEmail,
    secondPassword,
    secondPlayerName: "Second Tester",
    contentHash: nextCompiled.contentHash,
    contentVersion: nextCompiled.bundle.contentVersion,
    berries: 3,
    herbs: 2,
    secondPlayerBerries: 1,
    hp: 20,
    xp: 45,
    coins: 16,
    questStatus: "claimed",
    berryNodeRemaining: 6,
    herbNodeRemaining: 5
  }, null, 2), "utf8");

  process.stdout.write("PASS: Payload publish → Nakama → Godot-compatible content → gameplay/security → live content update → concurrent two-player shared-world gathering.\n");
}

async function verifyRestart() {
  assert(fs.existsSync(statePath), "Smoke state file is missing; run the initial smoke first.");
  const saved = JSON.parse(fs.readFileSync(statePath, "utf8"));
  const token = await nakamaAuth(saved.nakamaEmail, saved.nakamaPassword, false);
  const state = await rpc("game.bootstrap", token);
  assert(state.contentHash === saved.contentHash, "Active content bundle changed after Nakama restart.");
  assert(state.contentVersion === saved.contentVersion, "Active content version changed after Nakama restart.");
  assert(state.character && state.character.displayName === saved.playerName, "Character was not preserved after Nakama restart.");
  assert(state.inventory["item.wild-berries"] === saved.berries, "Berry inventory was not preserved after Nakama restart.");
  assert(state.inventory["item.bitter-herb"] === saved.herbs, "Herb inventory was not preserved after Nakama restart.");
  assert(state.progression.hp === saved.hp && state.progression.xp === saved.xp && state.progression.coins === saved.coins, "Progression was not preserved after Nakama restart.");
  assert(state.quests["quest.first-supplies"].status === saved.questStatus, "Quest state was not preserved after Nakama restart.");
  assert(state.world.nodes["node.berry-patch"].remaining === saved.berryNodeRemaining, "Berry node state was not preserved after Nakama restart.");
  assert(state.world.nodes["node.bitter-herb-patch"].remaining === saved.herbNodeRemaining, "Herb node state was not preserved after Nakama restart.");

  const secondToken = await nakamaAuth(saved.secondEmail, saved.secondPassword, false);
  const secondState = await rpc("game.bootstrap", secondToken);
  assert(secondState.character && secondState.character.displayName === saved.secondPlayerName, "Second player character was not preserved after Nakama restart.");
  assert(secondState.inventory["item.wild-berries"] === saved.secondPlayerBerries, "Second player inventory was not preserved after Nakama restart.");
  assert(secondState.world.nodes["node.berry-patch"].remaining === saved.berryNodeRemaining, "Second player did not observe the persisted shared world node.");
  process.stdout.write("PASS: Nakama restart preserved two player accounts, independent inventories, shared world state, active content, quest and progression while CMS was offline.\n");
}

(async () => {
  if (process.argv.includes("--verify-restart")) await verifyRestart();
  else await initialSmoke();
})().catch((error) => {
  process.stderr.write((error && error.stack) ? error.stack + "\n" : String(error) + "\n");
  process.exitCode = 1;
});
