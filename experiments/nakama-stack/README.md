# IDLE-RPG greenfield stack proof: Nakama + Godot + CMS

This isolated experiment evaluates Nakama as a possible game foundation from a greenfield perspective. It does not import the existing Fastify/Game Core and is not approved for production or merge into `main`.

**Automated integration status:** the complete isolated stack proof passed in [GitHub Actions run 51045086101](https://github.com/PandaGarry/IDLE-V2/actions/runs/51045086101). This includes CMS publication, authoritative gameplay, real Godot SDK calls, CMS shutdown, Nakama restart and durable-state verification. It does not replace desktop visual/input QA.

## Stack and responsibilities

- **Nakama 3.43.0** — account/session, authoritative TypeScript runtime, RPC, game state and content bundle storage.
- **PostgreSQL 17.12** — one database server for the complete stack. Nakama and Payload use separate databases (`nakama`, `payload`) and separate least-privilege login roles.

Heroic Labs' install pages still contain older CockroachDB-centric wording, but a Heroic Labs staff reply confirms PostgreSQL is officially supported and Heroic Cloud's current production architecture uses PostgreSQL. This proof pins Nakama 3.43.0 + PostgreSQL 17.12 and treats their actual migration/storage/restart tests as the compatibility gate. References: [Heroic Labs staff confirmation](https://forum.heroiclabs.com/t/support-for-microsoft-sql-server/5941/4), [Heroic Cloud architecture](https://heroiclabs.com/docs/heroic-cloud/introduction/architectural-overview/), [Nakama architecture](https://heroiclabs.com/docs/nakama/getting-started/architecture/).
- **Godot 4.8** — game client, presentation, input and UI.
- **Heroic Labs Nakama Godot SDK 3.4.0** — client transport adapter; verified with Godot 4.8 in the full CI proof for import, authentication, gameplay RPC and re-authentication after Nakama restart. Desktop rendering, input and reconnect UX still require local PC validation.
- **Payload 4.0.0-beta.15** — first CMS authoring/publish candidate.
- **Shared content contract** — JSON Schema, relationship validation, canonical ordering and SHA-256 hash. Both CMS candidates must export this same contract.

Payload is not in the gameplay request path. Publishing sends a validated bundle to a server-to-server Nakama RPC. Nakama stores immutable bundles and an active-version pointer; Godot receives the active projection from Nakama. Shared world state uses a stable `worldId`, so a text/balance publication does not reset depleted resource nodes. Reconciliation preserves remaining quantities for unchanged node IDs and item types, initializes new/changed nodes, and removes definitions no longer present.

## Prerequisites

- Docker Desktop with Docker Compose v2.
- Godot 4.8 stable.
- Windows PowerShell 5.1+ (PowerShell 7 recommended).
- No host Node/npm installation is required for the Docker builds.

## Configure and start (Windows PowerShell)

Prerequisites: Docker Desktop with Compose v2, Windows PowerShell 5.1+ (PowerShell 7 recommended), and Godot 4.8 stable.

From the repository root, run the one-command local bootstrap:

~~~powershell
powershell.exe -ExecutionPolicy Bypass -File experiments/nakama-stack/scripts/start-stack.ps1
~~~

The script creates a local `.env` with cryptographically random secrets if one does not already exist, validates Compose, builds and starts PostgreSQL/Nakama/Payload, waits for both HTTP health endpoints, and installs the pinned Nakama Godot SDK 3.4.0 into the local Godot project. It never overwrites an existing `.env` and never removes the database volume.

Do not commit `experiments/nakama-stack/.env`. The local client key in Godot must match `NAKAMA_SERVER_KEY`. The `NAKAMA_HTTP_KEY` is server-to-server only and must never be included in Godot or browser code.

To stop the services without deleting saved data:

~~~powershell
powershell.exe -ExecutionPolicy Bypass -File experiments/nakama-stack/scripts/stop-stack.ps1
~~~

To inspect service state and logs:

~~~powershell
docker compose --env-file experiments/nakama-stack/.env -f experiments/nakama-stack/compose.yaml ps
docker compose --env-file experiments/nakama-stack/.env -f experiments/nakama-stack/compose.yaml logs -f nakama cms
~~~

Endpoints:

- Nakama HTTP API: http://127.0.0.1:7350
- Nakama Console: http://127.0.0.1:7351
- Payload Content Studio: http://127.0.0.1:3000/admin

On the first Payload visit, create the initial administrator account. User creation is restricted to the first account or an authenticated administrator.

## Payload admin troubleshooting (Windows local development)

The admin UI is served by Next.js in development mode. The browser may show a failed WebSocket request to `/_next/hmr`; this is Next.js Hot Module Replacement (HMR), not the Nakama gameplay connection. The development config explicitly allows the two local hostnames used by this setup (`127.0.0.1` and `localhost`). Do not replace this with a wildcard origin.

After pulling the latest branch, rebuild only the CMS service (this preserves both PostgreSQL and Nakama data):

~~~powershell
docker compose --env-file experiments/nakama-stack/.env -f experiments/nakama-stack/compose.yaml up --build -d cms
docker compose --env-file experiments/nakama-stack/.env -f experiments/nakama-stack/compose.yaml logs --tail 120 cms
~~~

Then open **http://127.0.0.1:3000/admin** directly. On a truly empty CMS database, Payload should present its first-administrator setup flow (normally under `/admin/create-first-user`). Complete it once. If the login page appears instead, an administrator already exists in the persistent Payload database; use that account rather than trying to register another first user.

Useful checks:

~~~powershell
curl.exe -I http://127.0.0.1:3000/admin
curl.exe -I http://127.0.0.1:3000/admin/create-first-user
docker compose --env-file experiments/nakama-stack/.env -f experiments/nakama-stack/compose.yaml ps
~~~

A successful HTTP response alone does not prove the admin form hydrated. In browser DevTools, check that the `/_next/hmr` WebSocket upgrade succeeds and inspect the first red Console/Network error if it does not. If the admin form still does not become interactive, capture the CMS logs and the response status/body for the two admin URLs; do not delete the database volume as a troubleshooting shortcut.

## Author and publish content

1. Open Payload at http://127.0.0.1:3000/admin.
2. Open the **Game Content** collection and create a document.
3. Set **Content Version** to `test-ethelia-slice-001`.
4. Paste the complete JSON from `experiments/nakama-stack/content/test-content.json` into the **Bundle** field.
5. Save the document. The field is a JSON editor; the shared schema and cross-reference compiler enforce the contract at publish time before any bundle reaches Nakama.
6. Open the document's URL and copy its document ID.
7. While signed in to Payload, open the browser developer console and run the following, replacing the ID:

~~~javascript
fetch('/api/game-content/REPLACE_WITH_DOCUMENT_ID/publish', {
  method: 'POST',
  credentials: 'include'
}).then(async (response) => {
  const result = await response.json()
  console.log(response.status, result)
})
~~~

The endpoint validates schema and cross-references, computes a canonical SHA-256 hash, calls Nakama using the private HTTP key, and marks the document published only after Nakama accepts it. A successful response contains the content version and hash.

If CMS is stopped after a successful publish, Nakama continues serving the active bundle. A later publication creates another immutable bundle and switches the active pointer; rollback support is part of the next acceptance stage.

## Install and run Godot client

From the repository root:

~~~powershell
powershell.exe -ExecutionPolicy Bypass -File experiments/nakama-stack/scripts/install-nakama-godot-sdk.ps1
~~~

Then:

1. Open `experiments/nakama-stack/godot/project.godot` in Godot 4.8.
2. Allow the editor to import the project and confirm the Nakama autoload is available.
3. Run the main scene.
4. Authenticate with a new test email and password of at least 8 characters.
5. Create a character. The client opens a guided desktop layout: account/character setup on the left, world map and current location in the main area, character/inventory/quest/combat status below it, and content-driven action groups at the bottom. This remains a functional prototype, not final art direction.
6. Try gathering berries/herbs/branches, accepting and completing the supply quest, crafting a tonic, travelling between the two locations, fighting the forest wolf and using the tonic.
7. Use **Обновить состояние** and verify the server returns the same inventory, quest, combat and progression state.
8. Close the client, reopen it, authenticate again and verify persistence.
9. For a shared-world check, launch a second client instance with a different email, create a second hero and gather from the same resource node. Both accounts must see the same remaining node quantity while their inventories remain independent.

The automated integration smoke additionally runs two player gather commands concurrently against the same shared node and checks both independent inventories, the single shared world state and persistence after Nakama restart.

The client calls `game.bootstrap`, `player.create_character` and the generic `game.execute` command dispatcher. `world.gather` remains a narrow compatibility RPC used by the automated negative/idempotency smoke test. It does not send account IDs, character IDs, item quantities, reward totals or inventory totals as trusted values.

## Shared content and command contracts

- `contracts/content-bundle.schema.json` defines the authoring/export shape, including stable `worldId`, for locations, connections, resource nodes, items, recipes, quests, enemies and localized text.
- `contracts/command-envelope.schema.json` defines the shared `game.execute` command envelope.
- `shared/content-compiler.cjs` validates schema and references, canonicalizes data and calculates SHA-256.
- `scripts/build-content.cjs` compiles the test fixture into the Nakama runtime's initial bundle.
- `content.publish` is server-to-server only; the public Godot client cannot publish content.
- `game.bootstrap` returns the active content version, hash, content projection, world node state and player projection.
- `world.gather` resolves the item and quantity from the active bundle on the server, checks location/stack/node constraints, and uses conditional writes for retries.

The fixture is test content, not approved Ethelia canon. The current gameplay feature modules cover travel, gathering, crafting, quests, turn-based PvE combat, consumables and XP progression using the same command registry and content contracts.

### Verify the actual Godot SDK connection (optional CLI gate)

After the CMS has published the active test bundle and Nakama is running, execute from the repository root:

~~~powershell
godot --headless --path experiments/nakama-stack/godot --script res://scripts/sdk_e2e.gd
~~~

This creates a separate test account through the official Godot SDK, reads the CMS-published bundle, creates a character, executes a quest command and saves temporary credentials under Godot's user-data directory. After restarting Nakama, run:

~~~powershell
godot --headless --path experiments/nakama-stack/godot --script res://scripts/sdk_verify_restart.gd
~~~

The second script re-authenticates through the SDK and verifies the character, quest and content version survived the server restart. These are real SDK-to-Nakama requests, not mocked calls.

## Add a new gameplay feature

The goal is to avoid implementing the same rule separately in CMS, Nakama and Godot. Extend the shared contract once, implement the authoritative rule once, then let the client render the result.

1. **Content contract:** extend `contracts/content-bundle.schema.json` with stable IDs, bounded parameters and references. Update `shared/content-compiler.cjs` reference checks and add a fixture case in `content/test-content.json`.
2. **Nakama feature handler:** add `nakama/src/features/<domain>.ts`. Implement a pure `FeatureHandler` that receives player/world/content snapshots and returns a proposed player/world transition plus a response. Use `features/shared.ts` for cloning, inventory, XP and quest helpers. Do not call Storage APIs directly from a feature handler.
3. **Register the action:** add the action name and handler to `nakama/src/features/registry.ts`, then include the file in `nakama/tsconfig.json`. The common `game.execute` boundary owns authenticated identity, command validation, durable idempotency receipts and conditional multi-object persistence.
4. **CMS:** author the new content in the Game Content bundle. Payload's publish endpoint runs the shared schema/reference compiler before calling Nakama; invalid content never becomes active.
5. **Godot:** the current client generates common resource, travel, recipe, quest, enemy and consumable actions from the published bundle. Add a custom Godot control only when the mechanic introduces a genuinely new interaction pattern; send the same `game.execute` envelope and render the server response.
6. **Verification:** add domain tests and an end-to-end smoke path for success, invalid input, duplicate retry, forged client values and persistence across restart. Run the isolated stack proof before considering the feature complete.

Feature handlers must remain deterministic for a given input snapshot. Any randomness, time-based effects, cooldowns or scheduled behavior must be explicit inputs/state, not hidden client authority or unbounded background loops.

## Stop and reset

Stop without deleting data:

~~~powershell
docker compose --env-file experiments/nakama-stack/.env -f experiments/nakama-stack/compose.yaml down
~~~

Destructive local reset — removes only the isolated Nakama and Payload database volumes and all test accounts/content:

~~~powershell
docker compose --env-file experiments/nakama-stack/.env -f experiments/nakama-stack/compose.yaml down -v
~~~

## Verification status — automated proof passed, desktop QA pending

<badge label="Automated full-stack proof: PASS" color="success"/>

- [GitHub Actions run 51045086101](https://github.com/PandaGarry/IDLE-V2/actions/runs/51045086101) passed all 22 steps from a clean environment.
- Verified pinned versions: PostgreSQL 17.12 (one server; separate nakama and payload databases/roles), Nakama 3.43.0, Payload 4.0.0-beta.15, Godot 4.8 stable and Nakama Godot SDK 3.4.0.
- Verified actual CMS first-admin registration, content document creation, publish endpoint, canonical SHA-256 validation and server-to-server publication into Nakama. Modified content with a stale hash is rejected.
- Verified authoritative game actions: character creation, resource gathering, idempotent retries, forged identity/reward rejection, quest acceptance/claim/rewards, crafting, travel, PvE combat, consumable healing and progression.
- Verified two independent players can gather concurrently from the same shared node without lost updates; inventories remain independent. A localization-only content update preserves depleted resource-node state because world storage uses stable worldId.
- Verified real Godot SDK authentication and RPC, not a mocked transport. Stopped Payload, restarted Nakama, re-authenticated through Godot SDK and verified player/quest/inventory/shared-world/content persistence while CMS was offline.
- **Still requires local PC validation:** Windows bootstrap execution, first-time Payload admin setup, visual rendering, mouse/keyboard behavior, two-window UI, reconnect UX and frame pacing.
- This is a bounded development proof, not production certification. No HA, backup/restore drill, load/performance, security audit or production readiness is claimed. WebSocket presence/chat/matchmaking are not part of this first gameplay slice.
