# CMS POC — единый план сравнительных испытаний

Дата актуализации: 2026-12-22. Статус: Payload 4 + Nakama vertical integration proof PASSED; comparative CMS POC remains IN PROGRESS. Strapi 5 comparator and full CMS-01..18 acceptance remain pending.
Кандидаты и порядок испытаний:
- Payload 4 beta + PostgreSQL — целевая major-линия и обязательный изолированный POC.
- Strapi 5 Community + PostgreSQL — обязательный comparator на том же минимальном наборе сущностей, fixtures, сценариев и export contract. Это не означает заранее равный стратегический приоритет.
- Payload 3 stable — дополнительный fallback только если Payload 4 beta провалит hard gate или stable 4.x timeline станет неприемлемым.
- Не создавать production content или публичный admin на beta; public production — после stable выбранного кандидата и прохождения hard gates.

Не подключать CMS к игровому production runtime до завершения тестов и отдельного решения владельца. POC изолирован от production DB, игровых сейвов, аккаунтов и секретов.

## Payload integration evidence — 2026-12-22

[GitHub Actions run 51045086101](https://github.com/PandaGarry/IDLE-V2/actions/runs/51045086101) verified the pinned Payload 4.0.0-beta.15 + PostgreSQL 17.12 integration as part of the complete Nakama/Godot stack:
- real first-admin registration and Game Content document creation;
- server-side schema/reference validation and canonical SHA-256 compilation;
- authenticated Payload publish endpoint calling Nakama with the private server key;
- Nakama activation and Godot retrieval of the published immutable bundle;
- CMS shutdown without interrupting gameplay, and persistence across Nakama restart.

**Scope limitation:** this is a bounded runtime integration fixture, not completion of the full CMS-01..18 matrix above. The larger Region/Location/Monster/Item/LootTable/Asset authoring model, full viewer/editor/publisher/admin RBAC, asset workflow, version-history/rollback UX, backup/restore and operational comparison remain unverified. Strapi 5 Community has not yet received the equivalent POC. Payload beta is not approved for production authoring or production deployment.

## Цель
Проверить удобство и безопасность управления игровым контентом Этелии. Все кандидаты должны реализовать одинаковую модель, сценарии, fixtures и экспортный контракт.

## Минимальная модель
1. Region: stable ID, slug, localized name/description, sort order, status.
2. Location: stable ID, region relation, localized name/description, level range, tags.
3. Monster: stable ID, localized name/description, location relations, combat profile ref, asset ref, status.
4. Item: stable ID, localized name/description, category, tier, icon asset ref, stackable, base value.
5. LootTable: stable ID, location/monster relation, entries {item ref, weight, quantity min/max}.
6. Locale: ru required; en optional in POC.
7. Asset: stable asset ID, path/key, mime, dimensions, approval state, provenance note.

Game mechanics such as damage formula, RNG, XP formulas, combat AI, inventory mutation and save migrations are explicitly outside CMS.

## Fixtures
Use deterministic small fixtures: 2 regions, 3 locations, 4 monsters, 8 items, 3 loot tables. Include invalid cases: broken relation, duplicate stable ID, zero/negative weight, quantity min > max, missing Russian name, missing asset and unapproved asset. Ability records may contain validated declarative parameters only; no executable scripts or arbitrary formula strings.

## Required scenarios

| ID | Scenario | Acceptance |
|---|---|---|
| CMS-01 | Install and clean boot | documented versions, reproducible lockfile, clean startup |
| CMS-02 | Model authoring | all entities and relations editable in admin |
| CMS-03 | Draft lifecycle | draft excluded from published bundle |
| CMS-04 | Publish lifecycle | authorized publisher can publish; viewer cannot |
| CMS-05 | Version history | inspect and restore prior content without broken relations |
| CMS-06 | RBAC | viewer/editor/publisher/admin permissions verified server-side |
| CMS-07 | Validation | invalid fixtures rejected with actionable entity/field errors |
| CMS-08 | Referential integrity | deletion/repointing of referenced entities is blocked or explicitly resolved |
| CMS-09 | Localization | Russian required; English fallback deterministic; missing required locale blocks publish |
| CMS-10 | Asset validation | missing, unapproved, wrong MIME and invalid dimensions block publish |
| CMS-11 | Bundle export | immutable versioned JSON with schemaVersion, contentVersion, generatedAt, contentHash |
| CMS-12 | Determinism | identical dataset yields identical canonical hash regardless of query order |
| CMS-13 | Runtime independence | exported bundle usable while CMS is offline |
| CMS-14 | Rollback | previous published bundle restored without mutating player saves |
| CMS-15 | API surface | least-privilege public read; admin endpoints unavailable to game client |
| CMS-16 | Security | auth/access controls, CSRF/CORS, upload restrictions, injection and secret scan |
| CMS-17 | Developer experience | schema/type generation, migrations, local setup and test ergonomics |
| CMS-18 | Operations | backup/restore, PostgreSQL compatibility, logs, upgrade and deployment burden |

## Export contract
- Read published records only.
- Resolve CMS relation IDs into stable game IDs.
- Validate cross-references, enums, numeric ranges, asset keys and locales.
- Sort collections and nested arrays by explicit stable keys.
- Normalize JSON serialization and calculate SHA-256 over canonical content (exclude volatile generatedAt).
- Emit manifest.json and immutable content/<contentVersion>/<hash>.json.
- Include source CMS, CMS schema version, content schema version and build commit.
- Fail closed: any validation error prevents publication.

## Test protocol
For each candidate record exact CMS/package versions, Node/package manager versions, OS/container and DB versions, commands, elapsed time, clean install, startup, schema generation/migration and CMS-01..18 pass/fail/blocked evidence. Include admin UX notes, resource use, known beta issues and migration risk.

Run one clean install of Payload 4 beta and one clean install of Strapi 5 Community in isolated environments against the same model, fixtures and CMS-01..18 acceptance matrix. Record exact versions, elapsed setup/maintenance effort, blockers and UX. Run Payload 3 stable only if Payload 4 beta fails a hard gate or stable 4.x timing becomes unacceptable. Fix reproducibility blockers and perform one final targeted pass per candidate; no infinite smoke loops.

## Decision rubric
Weighted 0–5 score: authoring ergonomics 20%; content modeling/relations 15%; drafts/versions/publishing 15%; security/RBAC 15%; deterministic export/integration 15%; operations 10%; upgrade confidence 5%; owner familiarity 5%.
Hard blockers override score: access-control bypass, unreliable relations, inability to publish immutable bundles, unmaintainable upgrades or unacceptable license/hosting constraints.

## Execution status
- Static release/documentation review: DONE.
- Architecture direction: Payload 4.x is the target major; isolated beta POC first. Strapi 5 Community is compared on the same bounded POC per AGENTS.md. Public production authoring requires a stable selected release and all hard gates; see docs/architecture/CMS_DECISION.md.
- POC model and acceptance plan: READY.
- Runtime installation and test execution: BLOCKED in this assistant environment: GitHub repository API is available, but no shell/terminal or live Codespace session is attached.
- Next executable step: run the isolated Payload 4 beta POC from an attached terminal/Codespace; commit lockfiles, logs and CMS-01..18 results. Do not expose secrets in logs.


## Дополнение: интеграция с greenfield Nakama + Godot proof (2026-12-22)

CMS POC остаётся сравнительным: Payload 4 beta и Strapi 5 Community используют одинаковую модель, fixtures, CMS-01..18 acceptance matrix и export contract. Для end-to-end эксперимента добавить fixture-сущность **ResourceNode** (stable ID, location ref, localized name/description, resource/item ref, bounded yield configuration, interaction tags, status). Она является declarative content, а не исполняемой логикой.

Интеграционный путь:
1. CMS authoring → published snapshot → независимая runtime validation/compiler → immutable JSON bundle + manifest/hash/version.
2. Публикация должна создавать новый immutable content version; rollback переключает активную версию без переписывания истории.
3. Bundle доставляется в Godot и в доверенный Nakama runtime context через явно описанный import/delivery adapter. Godot не может объявлять собственный bundle authoritative: Nakama сверяет content version/node ID и сам вычисляет награду по опубликованным server-approved параметрам.
4. Не выполнять CMS API-запросы внутри игрового RPC/tick. При недоступной CMS последняя опубликованная версия продолжает работать.
5. Не передавать клиенту право менять yield, item IDs, resource depletion, ownership или published version.

Integration acceptance:
- [ ] CMS ResourceNode fixture отображается в Godot с ru locale.
- [ ] Невалидный node/item/location ref блокирует publish.
- [ ] Повторный экспорт того же snapshot даёт тот же contentHash.
- [ ] Новая публикация даёт новую версию и меняет клиентскую проекцию после reload.
- [ ] Nakama отклоняет неизвестную/устаревшую версию и forged reward payload.
- [ ] CMS выключена после publish: опубликованный сценарий продолжает работать.
- [ ] Rollback возвращает предыдущую версию без изменения player save.

Historical snapshot before the vertical integration implementation. Superseded by the current CI evidence recorded below; the full acceptance matrix remains open until every gate passes.


## Nakama + Godot integration evidence correction (2026-12-22)

The active Compose topology has **one PostgreSQL 17.12 server container** and two isolated databases:
- Nakama → `nakama` database and dedicated `nakama` role.
- Payload → `payload` database and dedicated `payload` role.

Nakama and Payload share one PostgreSQL server process but not a database or login role. Heroic Labs staff confirmed PostgreSQL is officially supported; see https://forum.heroiclabs.com/t/support-for-microsoft-sql-server/5941. Payload uses its official PostgreSQL adapter.

The Nakama Dockerfile invokes compiler tests before generating content and compiling the runtime. The initial TypeScript TS2688 failure was corrected. Current run #152 (`50914816904`) passed Compose validation, runtime compilation, Nakama image build, shared PostgreSQL startup, SQL-level checks for both service databases and Nakama startup. Nakama health is still being checked; Payload, Godot, CMS publish and full gameplay/persistence criteria remain NOT VERIFIED.

Payload's custom publish route and Godot project's Nakama autoload are present in source. They are not yet evidence of a successful CMS publication, authenticated Godot session, or completed gameplay loop. CMS-01..18 remain a comparative Payload 4 beta vs Strapi 5 Community acceptance matrix; this Nakama integration proof does not select Payload as the final CMS and does not waive the Strapi comparator.


## Runtime content-integrity gate (2026-12-22)

The Nakama runtime now independently recomputes SHA-256 over the same canonical JSON representation used by the shared compiler before accepting any bundle through `content.publish`. It strips the supplied `contentHash`, canonicalizes object keys and stable array keys, calls Nakama's built-in `nk.sha256Hash`, and rejects mismatches. This avoids trusting a well-formed 64-character hash supplied by the publisher without checking the actual payload. The API is present in the pinned Nakama Common `v1.50.0` type definition and documented by Heroic Labs: https://heroiclabs.com/docs/nakama/server-framework/typescript-runtime/function-reference/.

The integration smoke now submits a deliberately modified bundle with the original hash and expects Nakama to reject it before the normal CMS publication path. Code commit: `09fb7b67513cafde1bdffa0d66e7defdd88ef5e6`; smoke-test commit: `117fda523e379154bc2c8215c07ea17b91b61b03`.

CI run `50912150574` (run #98, commit `09fb7b6`) has passed Compose validation, TypeScript runtime compilation and Nakama image build; isolated database startup succeeded and readiness is still running at the time of this note. The exact smoke-test commit has its own run `50912150574` only if its head is included; otherwise use the later run attached to `117fda5`. Do not record the end-to-end test as passed until the run's CMS publish, gameplay smoke and restart-persistence steps all complete successfully.


### CI run ID clarification (2026-12-22)

Correction to the preceding note: workflow run `50912131106` is run #98 for code commit `09fb7b67513cafde1bdffa0d66e7defdd88ef5e6`; workflow run `50912150574` is run #100 for smoke-test commit `117fda523e379154bc2c8215c07ea17b91b61b03`. Both have passed Compose validation, TypeScript compilation, Nakama image build and isolated database container startup. Both are still at the database-readiness step in the latest status snapshot; Nakama boot, Payload boot, CMS publication/gameplay smoke and restart persistence are not yet confirmed. Use run #100 as the evidence candidate for the tampered-bundle test because it includes the smoke-test change.


## CI failure analysis and corrective changes (2026-12-22)

The integration proof has not passed yet. The latest completed evidence was reconciled from job logs:

- Run #98 `50912131106`: TypeScript build failed because `FEATURE_COMMANDS` was referenced but not defined in the then-current build input.
- Run #100 `50912150574`: TypeScript compile and Nakama image build passed, but CockroachDB readiness failed. Container logs showed the SQL listener and node listener both attempting to bind `0.0.0.0:26257`.
- Run #109 `50912504595` and run #112 `50912607920`: later TypeScript failures exposed duplicate `FEATURE_COMMANDS` declarations (the modular `src/features/registry.ts` and an accidental inline duplicate) and `Object.assign` use unsupported by the ES5 TypeScript library target.

Corrections now present in the branch:
1. Keep the modular feature implementation and registry in `nakama/src/features/*`; remove the accidental inline duplicate from `main.ts`.
2. Keep runtime code ES5-compatible; feature modules use explicit copy helpers rather than `Object.assign`.
3. Separate CockroachDB node listener on `26258` from SQL listener on `26257`, with matching advertise addresses. Nakama continues to connect to SQL on `cockroach:26257`.
4. Runtime independently recomputes and verifies canonical SHA-256 before accepting a published bundle; the smoke test submits a tampered payload and expects rejection.

The fixes above are implemented in the current branch source, but a new passing workflow run for the corrected head is still required. Do not mark container boot, CMS boot, Godot import, gameplay smoke or restart persistence as passed based on these source changes.


### Latest workflow snapshot after fixes (2026-12-22)

- Run #115 `50912814523` (modular runtime registry; prior Cockroach listener config): Compose validation, Nakama TypeScript compile and Nakama image build passed; database readiness was still running in the latest queried snapshot.
- Run #116 `50912915493` (includes separate Cockroach RPC/SQL ports): Compose validation, Nakama TypeScript compile and Nakama image build passed; isolated databases started and readiness was still running in the latest queried snapshot.
- The #116 job has not yet reached Nakama startup, Payload startup, Godot import, CMS/gameplay smoke or restart persistence. These gates remain NOT VERIFIED.
- Cockroach's official networking guide documents the separate SQL/RPC pattern with SQL on 26257 and node traffic on 26258: https://docs.cockroachlabs.com/docs/stable/cockroach-start. The current Compose flags follow that pattern.


## Consolidated database architecture decision — 2026-12-22

The stack proof is being changed from two database servers to **one PostgreSQL 17.12 server**. This is not a decision to put every service into one shared schema: Nakama receives its own `nakama` database and dedicated `nakama` login role; Payload receives its own `payload` database and dedicated `payload` login role. They share the PostgreSQL server process, backup/monitoring endpoint and operational lifecycle while retaining separate database ownership and migrations.

Evidence review: Heroic Labs staff explicitly confirmed PostgreSQL is officially supported by Nakama (forum clarification dated 2025-01-22), and the current Heroic Cloud architecture describes PostgreSQL as the game-data database. Some installation/configuration pages still retain CockroachDB-centric wording, so the experiment must validate the exact pinned Nakama 3.43.0 image with PostgreSQL 17 rather than treating a documentation statement as sufficient. Payload's official PostgreSQL adapter uses Drizzle and node-postgres.

Implementation on this branch replaces the CockroachDB and separate Payload PostgreSQL containers with one `postgres:17.12-alpine` service. A first-initialization script creates the two service roles and databases; Nakama migrations run against `nakama`, Payload uses `payload`. No database port is published to the host by default. CI now waits for both databases on that one server before starting Nakama and Payload.

Acceptance gates added/retained: PostgreSQL container health; both role/database readiness checks; Nakama migration and health; Payload startup; CMS publication into Nakama; Godot import and runtime; gameplay scenario; CMS-offline and Nakama-restart persistence. Until these pass, shared PostgreSQL is an implemented candidate configuration, not a verified compatibility result. If PostgreSQL 17 exposes a pinned-version Nakama incompatibility, record the exact failure and test a supported PostgreSQL version before reverting to CockroachDB.


### PostgreSQL single-server integration checkpoint — run #152 (2026-12-22)

Workflow run `50914816904` has passed: Compose validation, Nakama TypeScript compilation, pinned Nakama image build, PostgreSQL container startup, SQL-level readiness checks against both `nakama` and `payload` databases under their dedicated roles, and Nakama service startup/migration command. The Nakama health endpoint check is still in progress in the latest snapshot. This is the first runtime evidence that one PostgreSQL 17.12 server can host both service databases and that the pinned Nakama image can be launched against its dedicated PostgreSQL database. It is not yet evidence of completed Nakama health, Payload startup, Godot import, CMS publishing/gameplay or persistence after restart.


### Nakama on PostgreSQL — migration proof and startup correction (2026-12-22)

Run #152 `50914816904` reached the real Nakama startup on PostgreSQL 17.12. Nakama reported the database server version as PostgreSQL 17.12, successfully applied all 20 migrations, and a subsequent startup attempt reported zero pending migrations. The server then exited with the explicit configuration error `Name must be 1-16 characters` because the configured node name `idle-nakama-proof` exceeded Nakama's 16-character limit. This is not a PostgreSQL compatibility failure. The Compose node name is now shortened to `idle-proof` in commit `5b407a24b765691be49411e3fb48e21431d5e387`. Next CI must confirm Nakama health and continue to Payload/Godot/gameplay gates.
