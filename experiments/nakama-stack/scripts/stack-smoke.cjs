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
    body: payload === undefined ? "" : JSON.stringify(payload)
  });
  const result = await readJson(response, "Nakama RPC " + id);
  if (typeof result.payload === "string") {
    try { return JSON.parse(result.payload); } catch (_error) { return result.payload; }
  }
  return result.payload;
}

async function initialSmoke() {
  assert(httpKey, "NAKAMA_HTTP_KEY is missing.");
  const fixturePath = path.resolve(__dirname, "../content/test-content.json");
  const schemaPath = path.resolve(__dirname, "../contracts/content-bundle.schema.json");
  const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
  const schema = JSON.parse(fs.readFileSync(schemaPath, "utf8"));
  const compiled = compileContentBundle(fixture, schema);

  const tamperedBundle = JSON.parse(JSON.stringify(compiled.bundle));
  tamperedBundle.texts.en["location.forest-edge.name"] = "Tampered after compilation";
  const tamperResponse = await fetch(nakamaUrl + "/v2/rpc/content.publish?http_key=" + encodeURIComponent(httpKey), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(tamperedBundle)
  });
  assert(!tamperResponse.ok, "Nakama accepted a content bundle whose payload no longer matches its SHA-256 hash.");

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

  const playerName = "Stack Tester";
  await rpc("player.create_character", token, { displayName: playerName });
  const commandId = crypto.randomUUID().replace(/-/g, "");
  const forged = {
    commandId,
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

  const after = await rpc("game.bootstrap", token);
  assert(after.character && after.character.displayName === playerName, "Character did not persist after command execution.");
  assert(after.inventory["item.wild-berries"] === 1, "Inventory did not persist after command execution.");

  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify({
    nakamaEmail,
    nakamaPassword,
    playerName,
    contentHash: compiled.contentHash,
    contentVersion: compiled.bundle.contentVersion,
    berries: 1,
    nodeRemaining: 11
  }, null, 2), "utf8");

  process.stdout.write("PASS: Payload first-admin → authoring → schema validation → publish → Nakama content projection → character → authoritative gather → forged reward ignored → duplicate retry idempotent.\n");
}

async function verifyRestart() {
  assert(fs.existsSync(statePath), "Smoke state file is missing; run the initial smoke first.");
  const saved = JSON.parse(fs.readFileSync(statePath, "utf8"));
  const token = await nakamaAuth(saved.nakamaEmail, saved.nakamaPassword, false);
  const state = await rpc("game.bootstrap", token);
  assert(state.contentHash === saved.contentHash, "Active content bundle changed after Nakama restart.");
  assert(state.character && state.character.displayName === saved.playerName, "Character was not preserved after Nakama restart.");
  assert(state.inventory["item.wild-berries"] === saved.berries, "Inventory was not preserved after Nakama restart.");
  assert(state.world.nodes["node.berry-patch"].remaining === saved.nodeRemaining, "World resource state was not preserved after Nakama restart.");
  process.stdout.write("PASS: Nakama restart preserved active content, character, inventory and shared world resource state while CMS was offline.\n");
}

(async () => {
  if (process.argv.includes("--verify-restart")) await verifyRestart();
  else await initialSmoke();
})().catch((error) => {
  process.stderr.write((error && error.stack) ? error.stack + "\n" : String(error) + "\n");
  process.exitCode = 1;
});
