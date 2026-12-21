# Nakama + Godot + CMS proof

This is an isolated greenfield integration experiment. It does not import or depend on the existing Fastify/Game Core. It is not production configuration and must not be merged into the main game stack until the owner reviews the evidence.

## Current scope

- Nakama 3.43.0 with CockroachDB 25.4.24. Nakama officially supports CockroachDB; PostgreSQL is documented as development-only, so it is intentionally not used for the Nakama database proof.
- Nakama TypeScript runtime definitions pinned to nakama-common 1.50.0.
- Godot 4.8 stable client project.
- Nakama Godot SDK 3.4.0 is an external editor dependency and must be installed into the Godot addons/com.heroiclabs.nakama folder; its Godot 4.8 compatibility is an explicit test gate.
- CMS integration (Payload 4 beta and Strapi 5 comparator) is the next implementation layer; the current server fixture is deliberately marked test-content-v1, not world canon.

## Prerequisites

- Docker Desktop with Compose v2.
- Node/npm is not required on the host for the Nakama TypeScript runtime build; Docker uses Node 22.23.5 to compile it.
- Godot 4.8 stable.
- Nakama Godot SDK 3.4.0 from the official [Heroic Labs releases](https://github.com/heroiclabs/nakama-godot/releases). Extract the addons/com.heroiclabs.nakama directory into godot/addons/com.heroiclabs.nakama.

## Start the backend (Windows PowerShell)

From the repository root:

~~~powershell
Copy-Item experiments/nakama-stack/.env.example experiments/nakama-stack/.env
# Edit .env and replace both local-only passwords with long unique values.
docker compose --env-file experiments/nakama-stack/.env -f experiments/nakama-stack/compose.yaml up --build -d
docker compose --env-file experiments/nakama-stack/.env -f experiments/nakama-stack/compose.yaml ps
~~~

Nakama HTTP API: http://127.0.0.1:7350  
Nakama Console: http://127.0.0.1:7351

The console credentials are the values in the local .env. Godot's local client key must match NAKAMA_SERVER_KEY. Payload-to-Nakama publishing will use the separate NAKAMA_HTTP_KEY; never expose it in Godot or browser code. The local CockroachDB cluster is insecure and single-node for development only, not a production deployment. Do not use these development credentials outside this isolated machine.

## Run the Godot client

1. Install the Nakama Godot SDK as described above.
2. Open experiments/nakama-stack/godot/project.godot in Godot 4.8.
3. Run the main scene.
4. Enter a new email address and password (8+ characters), then click **Войти / создать тестовый аккаунт**.
5. Create a character, gather berries, then click **Обновить состояние**.
6. Close and reopen the client, authenticate with the same email/password and verify the character and inventory persist.

## Current RPC contract

- player.bootstrap: resolves the authenticated Nakama user and returns their player state.
- player.create_character: accepts only a display name; server assigns the character ID and enforces one character.
- world.gather_berries: accepts only a command ID and known node ID; server computes one berry, updates the shared test node and the player's inventory, and stores the command receipt for idempotent retries.

The client never supplies a trusted account ID, character ID, reward quantity or inventory total.

## Safe stop/reset

Stop services without deleting persistent data:

~~~powershell
docker compose --env-file experiments/nakama-stack/.env -f experiments/nakama-stack/compose.yaml down
~~~

Destructive local reset (deletes only this experiment's PostgreSQL volume): do this only when you intentionally want to erase all test accounts and progress:

~~~powershell
docker compose --env-file experiments/nakama-stack/.env -f experiments/nakama-stack/compose.yaml down -v
~~~

## Not yet implemented / not yet verified

- Payload/Strapi authoring, validation, bundle publish/import and rollback.
- Runtime consumption of CMS-authored resource node configuration.
- SDK compatibility and Godot scene import/runtime.
- Nakama image build, database migration/startup, TypeScript runtime compilation and RPC integration tests.
- Duplicate command, forged reward/ID and concurrent gather negative tests.
- GitHub Actions has validated the Compose YAML and compiled the Nakama TypeScript runtime to ES5 successfully (run 50907364578). Early CI attempts found and led to fixes for Compose interpolation, the missing git binary in the Alpine builder, and a TypeScript control-flow issue. The final Nakama image build is still in progress; the registry previously returned HTTP 429, so the image pull is retried a bounded number of times.
- No successful runtime compilation, Nakama startup, Godot import/runtime or full-stack E2E result has been confirmed yet. No local shell/Codespaces runtime is attached to the assistant session. Treat the first local run as an integration test, not as a verified release.
