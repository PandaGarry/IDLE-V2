# IDLE-V2 — дорожная карта разработки

Дата обновления: 2026-12-22  
Рабочая ветка: experiment/nakama-godot-cms (изолированный greenfield proof)  
Основной игровой дизайн: docs/GAME_DESIGN_BIBLE.md

## Текущая стадия

**Подготовка к полной разработке на Nakama + Godot + Payload; окончательное принятие платформы ожидает локального теста владельца.**

Game Design Bible 0.1 создана. Старые репозитории остаются read-only. Работа ведётся в отдельном IDLE-V2. PR #1 остаётся Draft; main не изменён и не объединяется без отдельного решения владельца.


## Nakama + Godot + Payload — статус proof и перехода к полной разработке (2026-12-22)

Владелец переоценил платформу с чистого листа и запросил полноценную интеграцию Nakama, Godot и CMS, не привязываясь к ранее начатому Fastify/Game Core. Изолированная ветка: `experiment/nakama-godot-cms`.

**Автоматический bounded full-stack proof PASSED:** [GitHub Actions run 51045086101](https://github.com/PandaGarry/IDLE-V2/actions/runs/51045086101), 22/22 steps. Проверены Nakama 3.43.0, PostgreSQL 17.12 (один сервер, отдельные databases/roles), Payload 4.0.0-beta.15, Godot 4.8 и Nakama Godot SDK 3.4.0; реальная CMS publication, Godot SDK auth/RPC, игровые команды, два игрока/общий ресурс, CMS-offline и persistence после Nakama restart. Это ограниченный development proof, не production certification.

**Текущий gate — OWNER LOCAL ACCEPTANCE.** Gordon выполняет текущую настройку/исправления; владелец проверяет Payload Admin и Godot desktop flow на ПК. До явного положительного решения владельца платформа остаётся кандидатом для целевой разработки. Не выполнять production migration, не менять main и не удалять прежний verified baseline. Desktop rendering/input/reconnect, Payload stable/security readiness, production operations/load/HA и полный CMS authoring/RBAC остаются отдельными gates.

Ниже в документе сохранены исторические журналы эксперимента. Их старые статусы NOT VERIFIED/IN PROGRESS относятся к моментам соответствующих записей и **не отменяют** более поздний успешный run 51045086101. Актуальный план полной разработки — раздел «Целевой T3 и план полной разработки игры».

### Сценарий proof (TEST CONTENT, не CANON)
Путник приходит к дальней ложе у Вороньего Брода, создаёт одного героя, посещает небольшую лесную поляну, собирает простой ресурс из опубликованного CMS content node, возвращается, выходит и входит снова. Godot получает контентную проекцию из immutable bundle; Nakama авторизует игрока, валидирует команду на сервере, рассчитывает награду и сохраняет состояние. Повтор команды не удваивает награду. Подмена account/character/node/reward отклоняется. После публикации новой версии CMS Godot/runtime видит обновлённый label/config; игровой путь не требует доступности CMS.

### План выполнения
1. **Foundation pinning:** проверить актуальные Nakama server/runtime/Godot SDK compatibility, выбрать точные версии и supported DB image, закрепить их; Docker Compose с изолированными volume/credentials, health checks и reset guard.
2. **Nakama runtime:** TypeScript module с account/session, character bootstrap, server-authoritative gather RPC, version-checked player aggregate storage, idempotency receipt, negative tests. Не использовать клиентские значения для наград и ownership.
3. **CMS pipeline:** Payload 4 beta и Strapi 5 Community проходят тот же bounded CMS POC; в fixture добавить ResourceNode и нужные ссылки. Compiler формирует canonical hash/version/manifest; publish/import/delivery path документирован. CMS не исполняет game rules.
4. **Godot client:** минимальная, но реальная сцена: login, character panel, test location, node interaction, inventory/result panel, logout/relogin. Использовать официальный Godot 4 Nakama SDK, проверить импорт/подключение и обработку сетевых ошибок.
5. **Integration:** clean startup → login → character → bundle load → gather → persisted response → logout/relogin → duplicate retry → server restart → content update. Дополнительно проверить второй клиент/presence, если это не задерживает основной путь.
6. **Evaluation:** зафиксировать correctness, developer ergonomics, SDK/runtime limitations, storage semantics, DB support, deployment/backup/upgrade, licenses, security and exit cost. Сравнить net benefit с текущим verified core, но не подгонять результат под него.

### Acceptance gate
- Один документированный startup/reset path; точные версии и безопасные placeholders, без секретов в Git.
- Godot запускается на локальном ПК и завершает сценарий без ручной правки кода.
- Сервер владеет identity, character ownership, node availability и reward computation.
- Storage обеспечивает проверенную версионность/идемпотентность для bounded aggregate; конкурентный повтор не дублирует награду.
- Сохранение переживает logout/relogin и перезапуск сервисов.
- CMS authoring → validation → immutable bundle → runtime consumption доказан; CMS offline не ломает опубликованный gameplay.
- Negative cases: forged account/character IDs, forged reward, invalid node, duplicate command ID, stale version, unauthorized storage write.
- Targeted tests and CI evidence относятся к конкретному commit. Visual/input/frame QA остаётся за владельцем на ПК.
- Никаких production/scalability claims без отдельных load/security/ops gates.

**Решение по результатам:** Nakama может стать целевой платформой только после прохождения acceptance gate и подтверждения поддерживаемой конфигурации хранения. Colyseus не включать в этот proof. Если Nakama не проходит ключевые инварианты или требует неразумных обходных решений — зафиксировать причины и сохранить существующий baseline.

## Принципы работы

- Не проводить бесконечные аудиты и повторные проверки без конкретной причины.
- Не создавать отдельный документ на каждую идею. Основные живые документы: Game Design Bible, Technical Architecture, Development Roadmap.
- Использовать прежние проекты как базу решений; переносить конкретные системы по мере реализации, а не копировать приложения целиком.
- Для каждой системы: концепция → краткий контракт → реализация → целевые тесты → фиксация результата.
- APPROVED не означает IMPLEMENTED или VERIFIED.
- Не заявлять о runtime-тестах, которые не запускались на текущем commit в исполняемой среде.
- Исходные репозитории не изменять; main не менять; destructive migrations и операции с данными — только по отдельному разрешению.
- Не блокировать разработку вопросами, которые можно решить при реализации конкретной системы.

## Модель разработки полноценной игры

Разработка ведётся как последовательное расширение устойчивого игрового ядра, а не как независимое создание множества экранов или функций.

### Архитектурная стратегия
- Сначала строим минимальное, но реальное ядро: идентичность игрока/персонажа, авторитетное состояние мира, доменные транзакции, сохранение, контентные контракты и границы приложения.
- Не создаём универсальный игровой движок «на все случаи» заранее. Ядро получает только те абстракции, которые подтверждены как минимум двумя реальными потребностями либо необходимы для инварианта/безопасности.
- Начинаем с модульного монолита. Каждый игровой домен владеет своим состоянием и правилами; другие домены взаимодействуют через явные application contracts/events, а не через прямое изменение чужих таблиц или внутренних объектов.
- Разделяем code-owned invariants и управляемые данные: CMS может задавать контент, композицию и баланс в установленных пределах, но не может обходить серверные правила, транзакции, ownership или безопасность.
- Контентный pipeline остаётся независимым от конкретной CMS. CMS — инструмент авторинга и публикации; runtime использует проверенные неизменяемые bundles.

### Цикл реализации каждой системы
1. Определить игровой смысл и место системы в мире/петле игрока; не придумывать CANON без подтверждения.
2. Зафиксировать владельца состояния, входы/выходы, инварианты, ошибки, зависимости и границы ответственности.
3. Определить acceptance scenarios и regression cases до реализации.
4. Реализовать минимальный сквозной вертикальный путь через domain → application → persistence/API → presentation/content, не подменяя работающую функцию заглушкой.
5. Проверить unit/invariant tests, интеграцию с реальной инфраструктурой для критических гарантий и затронутый пользовательский путь.
6. Обновить существующие живые документы и Roadmap; зафиксировать commit, CI run и ограничения доказательства.
7. Только после этого расширять систему следующими сценариями и контентом.

### Стабилизация и расширение
- Стабильность означает доказанные инварианты, повторяемые тесты, безопасные ошибки/повторы, миграции и совместимость, а не просто отсутствие ошибок в одном happy path.
- Для денежных/ресурсных операций, инвентаря, прогресса, сохранений и наград обязательны транзакционные и идемпотентные гарантии там, где возможны повторы или конкуренция.
- Для симуляций и баланса — детерминированные входы, seeded RNG, воспроизводимые fixtures и проверка граничных состояний.
- Новая механика расширяет зарегистрированные доменные возможности через явные контракты; она не должна добавлять специальные исключения в центральное ядро без общей причины.
- Интеграционные и регрессионные тесты добавляются вместе с новой возможностью. Полный набор прогоняется на значимых контрольных точках и перед релизом, а не бесконечно после каждого изменения.
- Не начинать следующую крупную систему, пока текущая не имеет работающего вертикального пути и достаточных проверок для заявленного уровня риска.
- Масштабирование инфраструктуры, микросервисы и сложные абстракции вводятся по измеренным ограничениям, а не на основании предположений о будущей нагрузке.

### Критерий готовности игрового блока
Блок считается реализованным только когда определены его domain ownership и контракты, есть рабочий пользовательский сценарий, persistence/ошибки/повторы обработаны, данные валидируются, тесты проходят на актуальном commit, а документация отражает фактический статус. DESIGN/APPROVED, CODED, TESTED и VERIFIED — разные статусы.

## Greenfield game stack proof — Nakama + Godot + CMS

**Статус: IN PROGRESS — Nakama selected for full isolated proof, not yet accepted as final production foundation.** This replaces the earlier narrow Colyseus evaluation, which was based on the existing Fastify core. The owner explicitly requested a clean-sheet comparison; Colyseus is not part of this proof.

### Architecture being tested

- **Godot 4.8:** client engine — scenes, visuals, camera, input, animation, audio and UI. No trusted rewards, inventory changes or combat calculations on the client.
- **Nakama 3.43.0:** game backend — sessions, server-authoritative TypeScript runtime, RPC, persistence, realtime capabilities and game feature modules.
- **PostgreSQL 17.12:** один database server с раздельными `nakama` и `payload` databases и least-privilege roles. Это упрощает локальный стек без совместного владения таблицами. Официальные материалы Heroic Labs противоречивы: staff подтвердил официальную поддержку PostgreSQL, а Heroic Cloud использует PostgreSQL; pinned Nakama 3.43.0 проходит отдельный compatibility gate.
- **Payload 4.0.0-beta.15:** first CMS authoring/publish candidate, with Strapi 5 Community still required as the equal-scope comparator.
- **Shared content contract:** one JSON Schema and compiler for CMS exports, Nakama runtime validation and Godot projections.

CMS publication is out of the gameplay hot path: CMS validates and hashes a bundle, calls a server-to-server Nakama RPC, Nakama stores an immutable bundle and active pointer, and Godot reads the active content projection from Nakama. The game remains operational when CMS is unavailable after a successful publish.

### Why the database split is intentional

Heroic Labs documentation still contains CockroachDB-centric installation wording, but Heroic Labs staff explicitly confirmed PostgreSQL is officially supported and Heroic Cloud production architecture uses PostgreSQL. The proof therefore pins PostgreSQL 17.12 and validates the exact Nakama 3.43.0 image. Nakama and Payload use separate databases and login roles on the same server; their data ownership and migrations remain isolated.

### Extensible feature architecture

A new mechanic must be added as a feature module, not as scattered per-client/per-CMS special cases:
1. Content schema: stable IDs, bounded authorable parameters, relationship validation and version compatibility.
2. Server feature: domain rules and state transitions, registered command handlers, persistence ownership and error semantics.
3. Application command: common envelope, authenticated identity resolution, idempotency and authoritative result.
4. Godot presentation: scene/view model and transport call; the client renders server results.
5. Tests: domain cases, persistence/concurrency, forged payloads, retry/reconnect and a Godot flow.

The first playable slice is expanding from gather-only into travel/exploration, gathering several resources, inventory/stack limits, crafting, quest objectives/rewards, turn-based PvE combat, consumables and XP progression. The fixture is test data, not approved Ethelia canon.

### Repository implementation status (2026-12-22)

Branch: `experiment/nakama-godot-cms`. Existing core, audit branch, Draft PR and `main` remain untouched.

Implemented in repository:
- Docker Compose for Nakama + one PostgreSQL 17.12 server with separate Nakama/Payload databases and roles.
- Pinned Nakama runtime base image and TypeScript runtime build; official Nakama common definitions.
- Runtime RPCs: content publication (server-to-server only), bootstrap/content projection, character creation, generic authoritative command dispatch and legacy gather alias.
- Feature registry/modules: travel, gathering, crafting, quest accept/progress/claim, deterministic PvE combat, consumable healing, rest and XP/level progression. All use shared state-transition helpers and durable per-command receipts.
- Godot renders a content-driven schematic world map and dynamically generates resource, travel, recipe, quest, enemy and consumable actions from the active content bundle; no hardcoded per-item/per-node UI buttons.
- Immutable content bundle storage by SHA-256 and active-version pointer; shared world state is keyed by stable `worldId`, not content hash. Content publication reconciles node definitions while preserving depletion for unchanged node IDs/item types.
- Shared JSON Schema for locations, connections, resource nodes, items, recipes, quests, enemies and localized text.
- Shared content compiler for schema/reference checks, stable canonicalization and SHA-256.
- Test content fixture: two locations, three resource nodes, four items, one recipe, one quest and one enemy.
- Five passing content compiler tests in CI (fixture compile, stable hash, duplicate ID, dangling reference and out-of-range value).
- Payload authoring collection and authenticated publish endpoint; local CMS service runs in development mode so Postgres schema push is isolated to the disposable test database.
- Godot client scaffold and PowerShell installer for Heroic Labs SDK 3.4.0.

### Live-stack verification — PASSED

**Full automated integration proof:** [GitHub Actions run 51045086101](https://github.com/PandaGarry/IDLE-V2/actions/runs/51045086101), code commit `bc22af8`. The complete job finished successfully from a clean isolated environment.

Pinned stack verified together:
- PostgreSQL 17.12 — one server, separate `nakama`/`payload` databases and least-privilege roles.
- Nakama 3.43.0 — migrations, health, TypeScript authoritative runtime, RPC and durable state.
- Payload 4.0.0-beta.15 — admin readiness, authoring and authenticated publish endpoint.
- Godot 4.8 stable + Heroic Labs Nakama Godot SDK 3.4.0 — import, headless main-scene launch and real SDK calls.

Verified scenarios:
- Payload publishes a schema-validated canonical SHA-256 bundle; Nakama activates and serves it. Tampered content is rejected specifically on hash mismatch.
- Character creation, gathering, idempotent retry, forged identity/reward rejection, quest acceptance/completion/reward, crafting, travel, server-authoritative PvE, consumable use and progression.
- Two independent accounts gather concurrently from one shared node: inventories remain separate and the shared resource quantity has no lost updates.
- A localization-only content publication changes the immutable active bundle without refilling depleted resource nodes.
- The real Godot SDK authenticates, loads published content, creates a character, executes a quest command and reads the authoritative projection.
- Payload is stopped, Nakama is restarted, and the Godot SDK re-authenticates. Character, quest, active content, both player inventories and shared world state survive while CMS remains offline.

Implementation findings resolved by the final passing run:
- Nakama system-owned storage uses the reserved nil UUID `00000000-0000-0000-0000-000000000000`. A synthetic non-zero UUID caused a real PostgreSQL foreign-key failure; final reads/writes use the reserved system owner consistently.
- The TypeScript runtime requires an explicit valid `userId` on storage requests; the standalone Godot `SceneTree` test harness explicitly instantiates the SDK service instead of assuming editor autoload globals.
- Local Windows bootstrap creates random local secrets, starts the stack, waits for Nakama/Payload health, installs the pinned SDK and stops services without deleting the PostgreSQL volume. `.env` is ignored by Git.

### Not yet verified

- Actual Windows desktop rendering, mouse/keyboard behavior, visual two-window multiplayer, reconnect UX and frame pacing.
- Manual first-time Payload administrator setup and actual Godot editor interaction on the owner's PC.
- Strapi 5 has not yet been wired into Compose; its equal-scope CMS comparison remains a separate gate.
- No production-readiness, HA, load, performance or security certification is claimed by this single-node proof.

### Next bounded gates

1. Run the prepared stack on the owner's Windows PC, complete first-time Payload administrator setup and publish the test content bundle.
2. Launch the Godot main scene and validate account creation/login, character creation, every gameplay control, refresh, a second client, restart and operation with CMS offline.
3. Fix and document any Windows/editor/visual/input issues found during that desktop run.
4. Compare the proven Nakama stack with the verified baseline and make an explicit migration decision. Keep the Strapi 5 equal-scope CMS comparator as a separate decision gate.
5. Do not merge to `main`, cut over production or remove the existing baseline without explicit owner approval.

### Acceptance / safety rules

- All versions, environment variables and startup/reset instructions must be reproducible. No credentials in Git.
- No game save, reward or progression is owned by CMS or Godot.
- No CMS database query in gameplay; published content is immutable and locally available to Nakama.
- Server-side commands are validated, idempotent and concurrency-tested. Client-supplied IDs and reward values are untrusted.
- Content rollback switches an active pointer; it does not rewrite player saves.
- CI headless checks are not visual QA. Actual Godot controls, layout, frame pacing and reconnect must be checked on desktop.
- No production readiness, HA, load, security or performance claims from the single-node local proof.
- No change to `main`, no merge and no replacement of the existing core without explicit owner approval.

## Этапы

### 0. Основа проекта — IN PROGRESS
- [x] Восстановить решения и контекст прежних проектов.
- [x] Зафиксировать целевой CMS major: Payload 4.x + PostgreSQL; beta только для изолированного POC, production после stable и hard gates.
- [x] Создать Game Design Bible 0.1.
- [x] Сохранить подтверждённый пролог, стартовый город, расовый набор и четыре столпа отдельно от DRAFT-предложений.
- [ ] Консолидировать нужные положения из старых lore drafts в Game Design Bible и прекратить их дальнейшее разрастание.
- [x] Уточнить техническое направление: Payload как широкий административный control plane, runtime как отдельная авторитетная среда.
- [ ] Уточнить техническую архитектуру под общий мир и dual-mode gameplay.

### 1. Platform Foundation и административный control plane — NEXT
- [ ] Утвердить минимальные границы runtime, backend, game domain, content pipeline и world-state ownership.
- [ ] Поднять воспроизводимый workspace, минимальное приложение и CI.
- [ ] Подготовить PostgreSQL и изолированный Payload POC с учётом beta/stable gate.
- [ ] Реализовать первый end-to-end путь: Payload → typed validation → compiler → immutable bundle + manifest → минимальный runtime consumer.
- [ ] Ввести версионирование схем и контента, совместимость bundle/runtime, reference validation и rollback-модель.
- [ ] Спроектировать общий permission model: granular RBAC, роли, аудит, preview, review/publish и разделение окружений.
- [ ] Подтвердить, что игра запускается с опубликованным bundle без доступности CMS.
- [ ] Утвердить повторяемый контракт игрового блока: владение данными, доменные интерфейсы, админ-инструменты, конфигурация, права, валидация, зависимости, публикация, версии и тесты.
- [ ] Ввести матрицу управляемости каждого блока: Content / Balance / Composition / Operation / Code-owned invariant.
- [ ] Не строить все будущие CMS-разделы сразу: проверить архитектуру на небольшом представительном наборе сущностей.

### 2. Контракты игровых систем
- [ ] Персонаж, четыре столпа, навыки и прогрессия.
- [ ] Предметы, инвентарь, экипировка и добыча.
- [ ] Сбор ресурсов и истощение/восстановление.
- [ ] Боевая модель и границы активного боя.
- [ ] Ремесло, очереди производства и экономика.
- [ ] Offline simulation, authoritative time и защита от повторного начисления.
- [ ] Save schema, миграции и восстановление.
- [ ] Определить registry действий/эффектов/условий и декларативную модель конфигурации механик.

### 3. World Builder и стартовый контент через CMS
- [ ] Создать минимальную модель блоков World & Geography → Settlement → Location → Environment Object, дополненную NPC и Item/Resource.
- [ ] Проверить стабильные ID, явные межблочные контракты, dependency validation и отсутствие циклических зависимостей.
- [ ] Создать тестовый контент через Payload, не зашивая конкретное поселение в код.
- [ ] Проверить preview, валидацию, публикацию, смену версии и rollback.
- [ ] Проверить, что блоки используют общие admin patterns, RBAC, audit и publishing, а не реализуют эти возможности каждый по-своему.
- [ ] После подтверждения модели спроектировать Вороний Брод и ближайшие окрестности как первый полноценный регион.
- [ ] Связать NPC-роли, услуги, ресурсы, угрозы, маршруты, поручения и первые производственные цепочки.
- [ ] Зафиксировать минимальный набор контента для вертикального среза.

### 4. Runtime и вертикальный срез
- [ ] Выделить чистый game domain, runtime, persistence и UI.
- [ ] Реализовать создание персонажа и пролог.
- [ ] Реализовать безопасную и опасную активности, сбор, предметы, экипировку и простое ремесло.
- [ ] Реализовать бой, добычу, восстановление и возвращение.
- [ ] Реализовать Idle-очередь и offline catch-up.
- [ ] Реализовать локальную сюжетную/порученческую цепочку и один коллективный проект поселения.
- [ ] Реализовать сохранение, повторный вход и восстановление состояния.
- [ ] Провести целевые unit/integration/E2E тесты на текущем commit и подтвердить запуск на реальном окружении.

### 4. Вертикальный срез — главный критерий качества
- [ ] Создание персонажа и пролог.
- [ ] Вороний Брод с NPC и полезными услугами.
- [ ] Безопасная и опасная активности.
- [ ] Сбор, предметы, экипировка и простое ремесло.
- [ ] Бой, добыча, восстановление и возвращение.
- [ ] Idle-очередь и offline catch-up.
- [ ] Локальная сюжетная/порученческая цепочка.
- [ ] Один коллективный проект поселения.
- [ ] Сохранение, повторный вход и восстановление состояния.
- [ ] Целевые unit/integration/E2E тесты на текущем commit.

### 5. Расширение
После успешного вертикального среза: новые зоны и регионы, специализации, подземелья, фракции, торговля, гильдии, региональная симуляция и коллективные события.

## T3 — надёжность authoritative world state

**T3.1 — VERIFIED (in-memory proof only).** Domain/repository semantics cover per-node versions, inventory versions, idempotency receipts and atomic in-memory commits. This is not evidence of database durability or multi-process concurrency.

**T3.2 async repository port — VERIFIED.** Reads, commits and receipt lookups use explicit Promise-based contracts. Application interaction discovery/execution and capability execution await repository operations. Strict typecheck, build and 11 domain/application tests passed on commit `7e36d29cdef241606bcba0d2ed9ba903b538b779` (run [50860378359](https://github.com/PandaGarry/IDLE-V2/actions/runs/50860378359)).

**T3.2 PostgreSQL adapter and migration runner — VERIFIED (bounded proof scope).**
- Pinned `pg@8.23.1` and `@types/pg@8.23.1`; pnpm lockfile generated and committed.
- PostgreSQL schema covers resource nodes, player inventory aggregates/items and idempotency receipts with safe-integer constraints.
- `PostgresWorldRepository` uses one checked-out Client per write transaction, conditional per-node updates, atomic inventory aggregate/item updates and durable receipts. Read snapshots use sequential queries in one read-only REPEATABLE READ transaction.
- `applyMigrations` uses a PostgreSQL advisory lock, a checksum ledger and a transaction per migration; migration SQL and its ledger row commit or roll back together.
- Concurrent migration runners, checksum drift and failed-migration rollback are tested.
- CI uses PostgreSQL 19.0. Initial baseline also passed on PostgreSQL 17.
- Final verified code commit: `98771edb512f37804080207a20bc8d14de42d850`; GitHub Actions run [50863158123](https://github.com/PandaGarry/IDLE-V2/actions/runs/50863158123).
- Strict TypeScript typecheck, build and **27 tests passed, 0 failed, 0 skipped** (11 domain/application tests, 15 PostgreSQL integration subtests and the suite container). No node-postgres concurrent-client query warning or uncaught asynchronous activity remained.

**T3.3 — Failure and recovery — IMPLEMENTING; core recovery sub-slice VERIFIED.** The PostgreSQL 19 run above covers:
- Two different nodes commit concurrently; concurrent increments to one player's inventory do not lose updates.
- Concurrent identical requests grant once; reuse of one key for different commands rolls back the losing transaction; last-resource contention has exactly one winner.
- Forced mid-transaction failure rolls back resource, inventory and receipt changes.
- A child process commits and exits; a fresh process retries and replays the durable receipt without a second grant.
- A child process exits ungracefully with an open transaction after a resource update; PostgreSQL rolls the uncommitted update back.
- A dropped client connection and explicit backend termination roll back open transactions; the pool obtains a healthy connection again.
- A retry after simulated response loss following commit replays the durable receipt.
- Migration concurrency, checksum mismatch and failed migration rollback are covered.

**Managed runtime lifecycle sub-slice — VERIFIED.** `startPostgresGameRuntime` validates connection/pool options, opens the pool, checks database health, applies the ordered migrations, creates the game application with the PostgreSQL repository, exposes a health probe and an idempotent close operation. Startup failure closes the pool. Code/test commit `63e96c05ec2324e406cbb9f82c575cfbcf50c07f`; PostgreSQL 19 GitHub Actions run [50863646533](https://github.com/PandaGarry/IDLE-V2/actions/runs/50863646533). The run passed 29 tests, including runtime startup, health, idempotent shutdown and startup-migration failure cleanup.

Remaining T3.3 work: define handling for ambiguous commit acknowledgement at the HTTP/realtime transport boundary, verify operational recovery objectives and database failover. The managed runtime is a composition primitive, not yet an exposed production HTTP service or deployment.

**Proof boundary:** this is a bounded PostgreSQL 19.0 integration proof, not production readiness. Host/kernel or storage failure, production failover, multi-host deployment, authenticated API integration and representative load/performance remain unverified. The current full-world `read()` snapshot is proof/debug oriented; large-world production paths need bounded aggregate reads/read models before rollout.

**T3.4 — Invariants and measured performance — IMPLEMENTING.** Four bounded sub-slices are VERIFIED:

1. **Property-based invariants.** Pinned dev dependency `fast-check@4.11.0`; property test commit `9f35305c99585c0c005c79cac5ba4e55be52bc8b`; CI run [50864146289](https://github.com/PandaGarry/IDLE-V2/actions/runs/50864146289). A deterministic property suite executes 100 generated command sequences (up to 100 operations each) and checks resource conservation, nonnegative/valid state, per-node version increments, per-player inventory version/item totals, idempotent replay and mismatched-key rejection.

2. **Bounded gameplay read models.** `WorldRepository` now exposes `readResourceNode` and `readGatherState`; the latter returns one node and one player's inventory from a single REPEATABLE READ snapshot. Interaction discovery and execution no longer request the full-world snapshot. `read()` is retained for diagnostics/admin proof only. Tests explicitly fail if gameplay paths call it, and PostgreSQL tests verify targeted projections and missing-record behavior. Initial bounded-read commit `7f5491b357c643255da12738ef351434eca780ed`; follow-up regression commit `efca8de98603095672c3fbc70e724367ee567cd7`; PostgreSQL 19 GitHub Actions run [50866071913](https://github.com/PandaGarry/IDLE-V2/actions/runs/50866071913). Strict typecheck, build and **33 tests passed, 0 failed, 0 skipped**. The follow-up proves an idempotent receipt still replays after its target has been retired, while returning the current inventory projection. Test files sharing the CI PostgreSQL database run serially.

**T3.4 diagnostic benchmark — EXECUTED SIX TIMES (informational only).** The isolated `pnpm bench:world` harness ran against disposable PostgreSQL 19.0 databases on Node v22.24.0 / Ubuntu GitHub Actions runners:
- [50865995293](https://github.com/PandaGarry/IDLE-V2/actions/runs/50865995293), initial read/independent-write baseline.
- [50866527750](https://github.com/PandaGarry/IDLE-V2/actions/runs/50866527750), refined fixture cleanup and resource-kind handling.
- [50867113338](https://github.com/PandaGarry/IDLE-V2/actions/runs/50867113338), first same-node and shared-inventory contention workloads.
- [50867426218](https://github.com/PandaGarry/IDLE-V2/actions/runs/50867426218), contention retry counters.
- [50867854028](https://github.com/PandaGarry/IDLE-V2/actions/runs/50867854028), exact-prefix cleanup verification and repeat contention workload; code commit `d83e3df6c35fab0e8b2fd894c93b6e033a0c3f37`.
- [50867961053](https://github.com/PandaGarry/IDLE-V2/actions/runs/50867961053), same-run comparison of immediate retry versus bounded exponential backoff; code commit `3d3bcc2c6d04e1eea87dba729f72748493e33358`.

Each run used 5,000 resource nodes, 500 player inventories, 10,000 inventory items and pool max 12. Read tests used 10 full snapshots and 250 samples per targeted projection. Write tests used 800 operations across 8 workers.

| Operation | p50 across runs | p95 across runs | p99 across runs | Throughput across runs |
|---|---:|---:|---:|---:|
| Full-world diagnostic snapshot | 71–147 ms | 79–164 ms | 79–164 ms | 6.7–13.8/s |
| Targeted resource-node read | 0.129–0.335 ms | 0.211–0.395 ms | 0.269–0.452 ms | 2,917–6,766/s |
| Node + player-inventory projection | 0.476–1.097 ms | 0.719–1.255 ms | 0.934–2.650 ms | 885–1,770/s |
| Independent-node gather transactions | 4.696–9.913 ms | 9.598–34.729 ms | 12.993–171.585 ms | 464–1,465/s |
| Eight workers contending on one resource node, immediate retry (three runs) | 19.3–37.8 ms | 84–162 ms | 141–254 ms | 140.8–265.5/s |
| Eight workers updating one inventory aggregate across distinct nodes (three runs) | 4.9–10.9 ms | 17.9–30.8 ms | 26.4–42.4 ms | 559–1,149/s |
| Eight workers on one node with 2–20 ms exponential backoff (one run) | 11.794 ms | 146.021 ms | 261.849 ms | 225.9/s |

The latest run compared both retry strategies on the same dataset. Immediate retry completed 800 same-node gathers in 5,967 attempts (5,167 retries; 7.46 attempts/success; max 46) at 140.8 successful operations/s. Exponential backoff (2–20 ms plus 0–2 ms worker jitter) completed the same 800 operations in 2,329 attempts (1,529 retries; 2.91 attempts/success; max 33) at 225.9/s. Backoff improved median latency from 37.8 ms to 11.8 ms and throughput by about 60%; p95 improved modestly (162 ms to 146 ms), while p99 was slightly worse (254 ms to 262 ms) and one outlier reached 760 ms. This is a single shared-runner experiment, not a production retry policy. It supports bounded backoff as a candidate but does not settle tail-latency tuning. A hot resource node remains a serialization hotspot; player-facing stale commands should refresh/revalidate rather than silently replaying the same action.

The wide spread across shared CI runs demonstrates why these values are diagnostic only: runner hardware and concurrent load are uncontrolled, and the ranges are not confidence intervals. Do not derive production capacity, SLOs or acceptance thresholds from them. Mixed production workloads, network distance, sustained load and production hardware remain unmeasured.

The harness requires `BENCH_DATABASE_URL` to target a fresh dedicated database ending in `_bench` or `-bench`; it refuses non-empty game-state tables, never truncates existing data, uses unique fixture IDs, deletes only its own prefix and verifies fixture cleanup. Dataset sizes, sample counts and write concurrency are configurable.

**Counter-overflow invariants — VERIFIED.** Code/test commit `3f1dbc29dd633017d1476fcf8433580fc56ac606`; latest PostgreSQL 19 CI run [50867960976](https://github.com/PandaGarry/IDLE-V2/actions/runs/50867960976). Strict typecheck, build and **37 tests passed, 0 failed, 0 skipped**. Application/domain boundaries reject unsafe version numbers; resource-node versions, player-inventory aggregate versions and item quantities cannot overflow JavaScript safe integers. Both in-memory and PostgreSQL adapters reject exhausted counters before exposing a partial result; PostgreSQL integration tests prove the resource update, inventory update and idempotency receipt all roll back together when an inventory counter is exhausted.

**T3.4 foundation gate — COMPLETE FOR API-PROOF ENTRY; production-like load remains a pre-release gate.** Property-based invariants, bounded gameplay read models, safe-counter checks, PostgreSQL transaction/recovery proofs and diagnostic contention benchmarks are in place. The diagnostic benchmark is not a capacity guarantee; production-like sustained load remains required before launch. It does not block defining the authentication/transport boundary.

**T3.5 — Authenticated HTTP command boundary — IMPLEMENTING; transport proof VERIFIED.**
- Pinned Fastify `5.12.10` and Zod `4.6.7` (MIT; exact versions in package manifest and lockfile).
- Added a required, provider-neutral authentication callback. It supplies the authenticated player identity; request bodies cannot choose `playerId`, `actorId` or `capabilityId`.
- Added `GET /v1/world/targets/:targetId/interactions` and `POST /v1/interactions/:interactionId/execute`.
- Authentication runs in Fastify's `onRequest` hook before request-body parsing; oversized unauthenticated payloads are rejected before parsing. Request schemas are strict and bounded; unsafe versions and unknown fields are rejected. The body limit is 16 KiB; unsupported media types, parser failures, not-found routes and domain errors map to stable sanitized envelopes.
- [x] Added `startGameServerRuntime`: startup probes PostgreSQL, applies migrations before listening, composes the HTTP API with the database health check, exposes an unauthenticated `/healthz`, and shuts down HTTP before closing the pool. Close is idempotent; failed listener startup closes the database pool.
- **Verified:** code/test commit `d99456dd0fdfc3151a3c720364b9bcd63ad83043`; PostgreSQL 19 CI run [50870444998](https://github.com/PandaGarry/IDLE-V2/actions/runs/50870444998); strict typecheck/build and **48 tests passed, 0 failed, 0 skipped**. The runtime integration test binds an ephemeral local port, checks public health, proves game routes still require authentication, verifies migration-backed PostgreSQL access and checks idempotent shutdown/pool closure.
- [x] Added the Better Auth session adapter boundary. It converts the full Fastify Node headers with `fromNodeHeaders`, asks Better Auth for the current session and resolves the account ID to a game-owned player ID through a server-injected resolver. Missing sessions and missing/invalid mappings are rejected; the client cannot choose the player ID.
- **Verified adapter boundary:** lockfile-refresh workflow [50871388801](https://github.com/PandaGarry/IDLE-V2/actions/runs/50871388801), source commit `e3b987d121699274cb98b70ba8034319ec5f4593`, resulting lockfile commit `23376ac66e5e62b7dff571297c49bec9822c57aa`; frozen install, strict typecheck/build and **50 tests passed, 0 failed, 0 skipped**. Adapter tests use a controlled session-reader double and verify cookie/header propagation plus server-side account-to-player resolution. They do NOT yet prove a live Better Auth instance, real PostgreSQL auth sessions, sign-in/out or revocation.
- [x] Added `startBetterAuthRuntime` using Better Auth 1.7.31 and a dedicated PostgreSQL `auth` schema. It creates the schema namespace, uses a separate pool with `search_path=auth`, applies Better Auth's programmatic migrations and exposes the session authenticator plus idempotent pool shutdown. Game-domain tables remain outside this schema.
- **Verified live Better Auth POC:** code/test commit `f0aa62a8a0318c77375fdbc57fd03347dbf78c83`; PostgreSQL 19 CI run [50872155967](https://github.com/PandaGarry/IDLE-V2/actions/runs/50872155967); strict typecheck/build and **52 tests passed, 0 failed, 0 skipped**. The new integration test creates a real email/password account and cookie session in PostgreSQL, restarts the Better Auth runtime, validates that the same session still resolves, revokes it with sign-out and verifies it is rejected. Each test uses a unique disposable auth schema and drops only that schema.
- **Still not production-ready:** sign-in/sign-up HTTP routes are not yet mounted; the account-to-character mapping is still an injected resolver rather than a durable game-owned table; email verification/delivery and final login methods are not selected; production secrets/configuration, CORS/trusted-origin policy, rate limiting, API versioning, proxy trust and deployment controls remain open. Better Auth 1.7.31 remains approved for the POC, not production. Cookie sessions are the default candidate; bearer-token mode is not enabled.

This API proof does not add gameplay capabilities or declare the server production-ready.

## Архитектурные ориентиры

- TypeScript strict, React, Vite, pnpm workspaces.
- Чистый TypeScript game domain; UI не владеет игровыми формулами.
- Явные clock и seeded RNG; детерминированные функции симуляции.
- Fixed-step runtime и ограниченный offline catch-up.
- IndexedDB/Dexie для локального состояния; облачная синхронизация за адаптером.
- Payload 4.x + PostgreSQL — полноценный административный control plane для игрового контента, конфигурации поддерживаемых механик и операций; runtime получает immutable validated bundles.
- World Simulation/backend владеет изменяемым общим состоянием мира. CMS управляет его определениями, разрешёнными настройками и аудируемыми административными операциями, но не является игровым сервером.
- Все изменения, выражаемые существующими типизированными данными и зарегистрированными примитивами механик, должны быть доступны через админку; новые исполняемые возможности требуют кода, а затем становятся настраиваемыми в CMS.
- Не исполнять произвольный непроверенный код из CMS в authoritative runtime.
- Supabase остаётся кандидатом cloud-инфраструктуры, не объявлен обязательным до уточнения контракта.
- Старые stores и save contracts не переносить автоматически.

## Источники прежних проектов

- IDLE-Test / Aethelia — основной источник зрелых игровых систем и контента.
- IDLE-RPG-V2 — исторический reference.
- REUSE / ADAPT / REWORK / NEW / ARCHIVE / REJECT — классификация конкретных элементов при включении в работу.
- Открытый upstream PR #21 не считается автоматически принятым кодом; pure-domain идеи можно оценивать при реализации боя.

## Тестовый статус и ограничения

На момент обновления документа изменения в Game Design Bible зафиксированы через GitHub API. Runtime приложения, CMS POC и gameplay тесты в этой среде не запускались. Никакая система не объявляется VERIFIED без конкретного commit и воспроизводимого результата.

## Условия перехода между этапами

Переходить дальше можно, когда результат этапа существует в коде/данных, его критерии приёмки выполнены и документация отражает фактическое состояние. Не требуется завершать все исследования старых репозиториев до начала вертикального среза.

## Цель административной системы

Админка должна позволять уполномоченным сотрудникам управлять практически каждой изменяемой частью игры — вплоть до отдельных объектов окружения и их параметров — без изменения исходников, если требуемое поведение уже поддерживается runtime и его декларативной системой правил. Это включает контент, композицию механик, баланс, условия, расписания, live-операции и публикацию. Новая исполняемая возможность по-прежнему создаётся в коде, проходит review/tests и затем становится конфигурируемой через Payload. Подробная граница и модель полномочий описаны в TECH_STACK_DECISION.md.

Текущий статус: направление административного control plane задокументировано как APPROVED DESIGN DIRECTION; реализация Payload, RBAC, compiler и runtime consumer не заявляется как выполненная или VERIFIED.


## Принцип модульных игровых блоков

Блок — основная единица функционального владения и административного управления, но не обязательная единица развёртывания. На старте строим модульную систему с явными контрактами, не набор микросервисов. У каждого блока есть сущности, правила/настройки, admin experience, права, аудит, валидация, зависимости, публикация, версия, тесты и критерии готовности.

Отдельные предметы, NPC и объекты окружения являются записями внутри доменных блоков, а не самостоятельными программными модулями. Блоки связываются стабильными ID и проверяемыми ссылками; скрытые межмодульные зависимости и циклы запрещены. Общие возможности (пользователи, RBAC, audit, media, localization, compiler/publishing) предоставляются платформой повторно.

Для каждого блока ведётся матрица управляемости: Content, Balance, Composition, Operation, Code-owned invariant. Первые четыре категории, если они поддерживаются runtime, доступны через Payload. Инварианты остаются защищёнными в коде только с документированным обоснованием.

Первый proof slice: World → Settlement → Location → Environment Object + NPC + Item/Resource. Успех — не наличие форм в админке, а полный цикл создания, связи, проверки, публикации immutable bundle, чтения runtime и безопасного переключения/отката версии.

Не выделять каждый блок в микросервис и не создавать кодовый пакет на каждую сущность. Границы блоков уточнять по реальному владению и зависимостям. Полный контракт и acceptance criteria находятся в TECH_STACK_DECISION.md.


## Spatial world foundation and adaptive map authoring

**Status: DESIGN DIRECTION APPROVED FOR PLANNING; implementation NOT STARTED.**

The world map and spatial model are foundational platform capabilities shared by gameplay domains. They must be designed before large-scale world-content authoring, but the first implementation remains a deliberately small proof slice.

### Architecture decisions to carry into implementation

- One versioned game-world coordinate contract; no screen-pixel coordinates in authoritative data.
- Conceptual hierarchy: World → Region → Territory/Area → Settlement or Wilderness → Location → placed entities.
- Keep domain blocks, spatial areas, runtime chunks and entity instances separate. A block is not a fixed inventory of objects; a runtime chunk is not an editorial boundary.
- Stable entity IDs survive rename, relocation, reordering and map/editor changes.
- Separate reusable definitions/templates, placed instances, authored layout and mutable live-world state.
- The map editor is a cross-domain spatial workspace. Entity behavior and data remain owned by their domain blocks.
- Support continuous coordinates plus optional grid snapping; entity definitions declare placement mode, footprint and constraints.
- Evaluate PostgreSQL + PostGIS for spatial geometry/indexing; do not hardwire it before the proof slice validates actual query and authoring needs.
- Keep one PostgreSQL cluster as the initial operational default if appropriate, with explicit schema/domain ownership. Do not create a universal untyped entity table.
- Store designer-tunable values as typed, versioned database-backed content/configuration. Keep derived values computed and security/transaction/domain invariants protected.
- CMS owns authored definitions and approved configuration. World Simulation/backend owns mutable shared-world state. Player persistence owns character state.
- Removing or moving an authored placement must not silently erase live state, player references or historical records.

### Platform/domain responsibilities

- **Spatial foundation / World Builder:** coordinate systems, map hierarchy, geometry, spatial queries, placement validation, map editing and publication integration.
- **Environment & Objects:** definitions and instances for trees, bushes, rocks, plants and props.
- **Resources & Gathering:** resource behavior, yields, depletion, regeneration and gathering rules linked to spatial resource nodes.
- **NPCs / Creatures / Encounters:** actor definitions and behavior; placements, routes, spawn areas and schedules reference spatial contracts.
- **Settlements & Infrastructure:** settlement boundaries, districts, buildings, stations, service points and local infrastructure.
- **Runtime/world-state services:** authoritative movement, dynamic actors, resource state, event state and other mutable simulation data.

### Revised first proof slice

1. Establish coordinate-system contract, units, axes, origin, bounds and version.
2. Create one small neutral test map, one area and one location.
3. Define reusable tree, berry-bush and rock templates.
4. Place independently identified instances with positions and footprints.
5. Provide a minimal map/editor view with inspect, select, move, retire/remove and place operations.
6. Validate bounds, geometry, overlap policy, terrain compatibility, references and permissions.
7. Demonstrate that moving an instance preserves its ID.
8. Publish a new immutable content bundle and inspect its manifest/diff.
9. Distinguish template edits, authored placement edits and mutable live-world state changes.
10. Confirm runtime consumption without CMS availability and define safe impact handling for already-live entities.

### Spatial foundation acceptance gate

- Coordinate semantics and transforms are documented and versioned.
- Definition, instance, authored placement and mutable state ownership are explicit.
- Domain block ownership is independent of location and runtime chunk.
- Stable IDs and cross-domain references are validated.
- Basic spatial queries and placement constraints work on representative data.
- Draft → validation → preview → immutable publication is reproducible.
- Admin permissions and audit cover map operations.
- Tests cover coordinate transforms, bounds, overlap, relocation, reference integrity and publication.
- No full-scale map editor, procedural world generator or MMO simulation is required for this first gate.

### Implementation order adjustment

The spatial foundation becomes a prerequisite within Platform Foundation and the World Builder proof slice. Do not expand the roadmap into a separate audit phase or attempt to design every future map tool now. Implement coordinate contracts and the smallest end-to-end editor workflow, then let concrete needs drive advanced map tooling.

## Persistent world, regional balance and long-term participation

**Status: DESIGN DIRECTION APPROVED FOR PLANNING; implementation NOT STARTED.**

### One logical world, not disposable player silos

The game should present one persistent logical world with shared history, identity, progression and social continuity. Do not solve population imbalance by creating disconnected player-selected servers whose economies and political histories diverge permanently. Physical runtime partitions, regional simulation workers and temporary location instances may be used for capacity and performance, but they must preserve the intended shared-world contracts for identity, markets, guilds, regional state and world events.

Exact topology, transfer rules, consistency boundaries and failure recovery are implementation decisions for a later capacity proof. Do not promise unlimited single-process scale or assume every location must run in one process.

### New-player arrival and veteran continuity

Design for asynchronous arrival: players will start at different calendar dates and play at different rates. Avoid a single irreversible power race in which early entrants permanently control all meaningful content.

Use a layered progression model:
- a protected onboarding path and meaningful starter economy;
- catch-up routes into current group and regional content, without granting instant mastery;
- horizontal progression, specializations, knowledge, reputation, collections and social roles;
- veteran prestige and mastery that preserve identity without an unlimited combat-power gap;
- recurring and scalable activities that remain useful to established players and accessible to newcomers;
- safeguards against permanent control of essential resources, land and services.

Do not rely on periodic full wipes as the default catch-up mechanism. Any seasonal or campaign reset must be scoped to explicitly resettable activities, not the persistent character and world foundation.

### Progression pacing

Long-term progression should become more demanding through new decisions, preparation, coordination and mastery, not merely exponential time requirements or endless stat inflation. Favor diminishing returns and horizontal breadth after major foundational milestones. Keep multiple valuable roles viable. Numeric curves, caps, catch-up rates and time budgets require a dedicated progression design and playtest; no values are approved here.

### Regional population balance

Use a hybrid design: establish comparable baseline opportunity across all five states, then apply bounded, transparent, needs-based support when persistent population or economic imbalance appears. Candidate levers include migration incentives, profession contracts, settlement grants, open building plots, restoration projects, NPC staffing and safety support. Popular hubs can experience land and infrastructure constraints while retaining the benefits of demand and trade.

Avoid blanket income penalties or hostile climate/event modifiers triggered solely by player popularity. Population telemetry must distinguish active players from long-term residents, economic activity and infrastructure capacity. NPC migration responds to durable living conditions, not momentary concurrent counts.

### Cross-region invasion campaigns

World invasions are a long-term design direction with warning, preparation, multi-region fronts, inter-state aid, bounded infrastructure damage and recovery. Defense must combine player contribution with baseline NPC garrisons and existing infrastructure so low-population states are not automatically doomed. Campaign scaling, warning windows, outcome bands, damage caps, cooldowns and recovery costs must be specified before implementation.

Political leadership is temporary and accountable. An alliance that loses a major defense campaign may lose office and receive a bounded cooldown before it can seek the highest office again; the cooldown must not exclude individual members from ordinary play or future participation through other groups.

### Delivery sequence

1. Define world persistence and ownership boundaries before choosing physical server topology.
2. Specify progression and newcomer catch-up goals before tuning numeric curves.
3. Establish regional baseline parity and population/economy signals.
4. Specify NPC migration and regional support levers.
5. Define the first regional project and shared contribution model.
6. Design a non-destructive invasion campaign with bounded outcomes and recovery.
7. Only then evaluate partitioning, event scheduling, capacity and operational tooling.

No runtime architecture, scale limit, balance curve or campaign behavior is verified by this planning section.


## Foundation bootstrap — 2026-12-21

**Status: APPROVED DIRECTION / NOT IMPLEMENTED.** The repository is the durable source of truth. Project decisions and meaningful outcomes must be recorded in the three primary living documents defined in `AGENTS.md`; do not create a new document for every discussion or audit.

### Goal

Turn the design foundation into a reproducible, executable monorepo without prematurely implementing the entire game. The first result is a small end-to-end vertical proof: authored world data → validation/compiler → immutable bundle → authoritative server → minimal client presentation.

### Delivery sequence

1. **Repository policy and design baseline**
   - Align `AGENTS.md` with the three-document source-of-truth rule.
   - Record the initial stack, CMS boundary, database ownership and deferred choices in `TECH_STACK_DECISION.md`.
   - Keep the Game Design Bible as the source for world and gameplay decisions.
   - Do not merge the existing draft PR or modify `main` without explicit approval.

2. **Minimal workspace skeleton**
   - Create pnpm workspace, pinned package manager, strict TypeScript base config, lint/format config, environment templates and a CI baseline.
   - Create only the initial applications/packages needed for the first vertical proof.
   - Do not scaffold every future game block or introduce Redis, Kafka, Kubernetes or microservices.

3. **Database and server proof**
   - Establish PostgreSQL development/test services and separate game/CMS databases or credentials.
   - Add the initial migration strategy and typed database access for game-owned records.
   - Implement a minimal Fastify server with health/readiness, configuration validation, request IDs and one authoritative transactional command.
   - Prove the game domain is independent of Fastify, database clients and browser code.

4. **Deterministic domain/runtime proof**
   - Implement explicit clock and seeded RNG ports.
   - Add one bounded deterministic simulation/use case and its invariant tests.
   - Establish save/content schema versioning only to the extent required by the proof; do not build the full progression system yet.

5. **Content pipeline proof**
   - Build a small neutral fixture set with stable IDs and references.
   - Validate the full reference graph and compile a reproducible immutable bundle with schema version, content version and hash.
   - Prove the runtime consumes the bundle without a CMS connection.
   - Keep Payload 4 beta isolated; no production player data or runtime dependency.

6. **CMS acceptance**
   - Run the existing CMS-01..18 and security gates against the isolated Payload 4 POC.
   - Confirm Node/PostgreSQL compatibility, RBAC, upload security, versions, restore, export, migration behavior and compiler integration.
   - Do not enable production authoring until stable Payload 4 and all hard gates pass. Use the documented fallback only if required.

7. **Minimal client and spatial proof**
   - Create a small responsive client that reads the runtime/content contracts rather than implementing game rules.
   - Add one neutral test map, coordinate contract, and a few definition/placement instances.
   - Demonstrate inspect, select, move, retire/remove and place with validation and stable IDs.
   - Do not build the full map editor or decide 2D/2.5D/3D rendering before this proof.

8. **CI and foundation verification**
   - Run clean install, lint, typecheck, unit/integration tests, production builds, migration checks, content validation and a focused browser smoke.
   - Record exact commit, commands, environment and results.
   - Runtime status remains NOT RUN / BLOCKED until an actual Codespaces or equivalent execution is available.

### Exit criteria

The foundation phase is complete only when the minimal vertical proof works from a clean environment, all relevant CI gates pass, game/CMS data ownership is isolated, published content is reproducible and the runtime works without CMS availability. This does not mean all planned game systems are implemented.

### Immediate next task

Create the minimal pnpm/TypeScript workspace and CI skeleton on `audit/source-repositories`, after checking the current branch head and existing PR diff. Then use Codespaces or another attached runtime to install and run the first targeted checks. Do not change `main`, merge the draft PR, or claim runtime verification without that execution.


## Adaptive Game Core and feature-extension workflow — 2026-12-21

**Status: DESIGN DIRECTION APPROVED; implementation NOT STARTED.** Full technical contracts live in TECH_STACK_DECISION.md; this section records delivery order and gates.

### Required outcomes

- [ ] Separate platform primitives, Game Core, domain blocks, registered runtime capabilities, declarative content/composition, application surfaces and infrastructure adapters.
- [ ] Define typed capability descriptors and deterministic registry; reject duplicate, missing, incompatible and cyclic dependencies.
- [ ] Define command/query/event contracts, domain ownership and transaction/idempotency boundaries.
- [ ] Define typed player interaction discovery, presentation contracts and authoritative command submission.
- [ ] Define constrained rule/formula/state-machine composition and execution budgets.
- [ ] Define module manifests, capability version compatibility and content bundle requirements.
- [ ] Define extension lifecycle for new capabilities and safe evolution/migration of existing capabilities.
- [ ] Define configuration coverage and code-owned invariants per implemented block.
- [ ] Extend the first vertical proof with one complete player interaction from content definition to authoritative state transition and client update.

### Implementation sequence

1. Start with platform primitives and one domain block; do not build a generic framework in advance.
2. Implement one registered capability with descriptor, typed input/output, preconditions, permission, state ownership and failure codes.
3. Add one command and one query; emit a domain event only after a committed mutation.
4. Expose an interaction description to the client and render it with a known presentation component.
5. Submit the interaction as a command; validate again on the server and prove duplicate, stale and forged requests cannot bypass rules.
6. Add content schema/compiler validation for capability ID/version and parameters.
7. Publish an immutable bundle, run the interaction with CMS disconnected, and reject unsupported versions safely.
8. Add a second capability or content composition to demonstrate extension without modifying unrelated domains.
9. Generalize registry/SDK/admin patterns only after repetition is demonstrated.

### Acceptance gate

The proof passes only when the game discovers a capability from validated registration, validates its definition, exposes a player interaction, executes an authoritative command through the owning domain, persists the state transition, publishes/consumes a compatible immutable bundle and produces a deterministic testable result. Arbitrary CMS script execution is neither required nor allowed.

### Immediate next task

Consolidate the conflicting legacy client-first stack introduction with the persistent-world architecture, then build the smallest executable proof around the capability lifecycle above. Keep stack decisions provisional until clean-install, compatibility, security and runtime tests pass.

## First executable architecture proof — 2026-12-21

**Status: VERIFIED (scoped CI proof) on commit `fbb27bc29baa34d3bbbb5f431914988504160f4c`.** GitHub Actions run: https://github.com/PandaGarry/IDLE-V2/actions/runs/50855077570.

### Delivered to the working branch

- Added the initial pnpm workspace and strict TypeScript configuration.
- Added a typed capability registry with versioned descriptors and immutable registration.
- Added a content compiler that checks interaction IDs, capability registration and capability versions, then creates an immutable versioned fixture bundle.
- Added a World domain resource transition and a repository port with atomic state/receipt commit semantics.
- Added a server application boundary that discovers valid player interactions, derives the capability from published content and injects authenticated actor identity.
- Added two capabilities (wood and berries) through the same execution path.
- Added focused tests for discovery, authoritative state transition, player-owned inventory, idempotency, player-scoped idempotency, stale/forged/unsupported requests, second-capability extension and unknown capability rejection.
- Added README and a GitHub Actions workflow for typecheck and tests.

### Verification state and blockers

- **Written:** source files and focused tests are committed.
- **Verified by CI on the recorded commit:** frozen dependency install, TypeScript typecheck, TypeScript build and all 7 focused tests (7 passed, 0 failed).
- A pnpm lockfile was generated by the clean CI install, committed, and then validated with `--frozen-lockfile`.
- The repository adapter is in-memory only; PostgreSQL implementation and crash/concurrency tests remain pending.
- HTTP/auth adapter and Payload publishing/consumer pipeline remain pending.
- The branch remains isolated; do not merge PR #1 or modify `main` without the owner's approval.

### Acceptance gate for this proof

The proof is accepted only after a clean install, typecheck and focused tests pass on one exact commit in CI or Codespaces. A passing test suite will verify the current in-memory adapter contract only; it will not verify PostgreSQL durability, production authentication, CMS integration or MMO scale.

### Next concrete step

Harden the repository/idempotency contract first, then implement PostgreSQL only after the contract and regression tests are stable. Do not expand into the full map editor, CMS admin UI or broad gameplay systems until the persistence and recovery gates are green.


## Core hardening T3 — 2026-12-21

**Priority: correctness and reliability before new gameplay scope.** This plan supersedes any earlier roadmap wording that suggests adding CMS, map editor or more domain features immediately after the first proof.

### Current refinement slice

- [x] Found and fixed historical-snapshot replay behavior: idempotency receipts now store the command outcome, not a stale full-world snapshot.
- [x] Made repository commit outcomes explicit: committed / duplicate / conflict.
- [x] Added recovery of an identical concurrent request through its committed receipt.
- [x] Initial replay regression suite passed 9/9 tests; the expanded aggregate/idempotency suite subsequently passed 11/11 tests (see T3.1 verification record).
- [x] Added regression tests for latest-state replay and simulated duplicate-commit race.
- [x] Focused CI gate passed on code commit `8f400f8ca8bd6ee06ed70927e48af0265a609f26`: frozen install, typecheck, build, 9/9 tests. Evidence: https://github.com/PandaGarry/IDLE-V2/actions/runs/50858097204
- [x] Reviewed and refined aggregate ownership before PostgreSQL schema design: per-resource-node versions and per-player inventory versions; unrelated resource nodes no longer share a global optimistic-concurrency version.

### T3.1 — Domain and repository contract — VERIFIED

- [x] Aggregate boundary: one resource node, one player inventory mutation and one idempotency receipt commit atomically.
- [x] Per-node and per-player-inventory versions; independent nodes do not create false conflicts.
- [x] Player-scoped idempotency, request identity binding and deterministic replay semantics.
- [x] In-memory state validation and safe-integer boundaries.
- [x] Regression coverage for stale versions, duplicate races, key reuse and current-state replay.

### T3.2 — PostgreSQL repository and migrations — VERIFIED

- [x] Async repository port and in-memory adapter.
- [x] PostgreSQL adapter using pinned `pg@8.23.1`; TypeScript declarations `@types/pg@8.23.1`.
- [x] Atomic node decrement, inventory aggregate/item increment and receipt insert on one checked-out client.
- [x] Constraints and conditional updates prevent negative quantities and safe-integer overflow.
- [x] Transactional migration runner: advisory lock, checksum ledger, per-migration transaction and rollback.
- [x] PostgreSQL 19 CI integration tests for concurrent migration runners, checksum drift, rollback, contention, duplicate replay and last-resource contention.
- [x] Dependency lockfile regenerated and frozen install verified.

### T3.3 — Failure and recovery — VERIFIED for the bounded PostgreSQL proof

- [x] Process restart preserves committed state and receipts.
- [x] Lost response after commit followed by retry replays the original receipt without duplicate reward.
- [x] Connection loss/backend termination and open-transaction process exit are covered.
- [x] Rollback tests prove resource, inventory and receipt changes remain atomic.
- [x] Concurrent same-node and same-player inventory operations are covered.
- **Limit:** host/storage failure, multi-host failover, ambiguous acknowledgement through a real network transport and production recovery objectives remain unverified.

### T3.4 — Invariants, bounded reads and diagnostics — VERIFIED within the stated proof scope

- [x] Property-based tests with `fast-check@4.11.0`: generated command sequences check resource conservation, state validity, monotonic versions and idempotency.
- [x] Gameplay read paths use targeted resource-node and node+player-inventory projections; full-world snapshots remain diagnostic/admin-only.
- [x] PostgreSQL projections use a consistent snapshot.
- [x] Safe-integer overflow tests cover resource versions, inventory aggregate versions and item quantities in both adapters.
- [x] Two diagnostic benchmark runs recorded full snapshots, targeted reads, projections and gather transactions.
- **Benchmark evidence:** runs [50865995293](https://github.com/PandaGarry/IDLE-V2/actions/runs/50865995293) and [50866527750](https://github.com/PandaGarry/IDLE-V2/actions/runs/50866527750). Across these shared-runner runs, targeted node-read p50 was 0.129–0.176 ms, node+inventory projection p50 0.476–0.695 ms, and gather transaction p50 4.696–4.744 ms at eight workers. These are diagnostic observations, not production capacity, SLOs or acceptance thresholds.
- **Limit:** same-node contention at representative scale, mixed production workloads, network distance, sustained load and production hardware remain unmeasured. Production-like performance acceptance is NOT VERIFIED.

**Expanded contention benchmark — VERIFIED as a diagnostic run.** Workflow [50869241671](https://github.com/PandaGarry/IDLE-V2/actions/runs/50869241671), code/harness commit `d31290d522e53c9dcf51b81b32338ae3de1e8a70`, PostgreSQL 19 / Node 22.24.0, 5,000 nodes, 500 inventories, 10,000 items, eight workers and 800 operations per write scenario:
- Independent node/player writes: p50 5.595 ms, p95 12.356 ms, p99 14.970 ms; 1,185.71 operations/s.
- Same-node optimistic retries without backoff: p50 22.632 ms, p95 97.011 ms, p99 155.613 ms; 244.80 operations/s; 7.40 attempts per successful operation on average (5,122 conflict retries).
- Same-node retries with benchmark-only exponential backoff (2–20 ms plus small worker jitter): p50 2.213 ms, p95 85.044 ms, p99 191.927 ms; 429.84 operations/s; 2.03 attempts per success (825 conflict retries). The median/throughput improved, but p99 and max latency worsened; this is a trade-off, not an automatic production-policy approval.
- Different nodes writing to one shared player inventory: p50 5.502 ms, p95 18.868 ms, p99 30.603 ms; 996.78 operations/s.

These contention loops are benchmark harnesses, not a production retry policy. The results identify two next investigation points: bounded/jittered retry behavior under target contention and serialization pressure on a shared player inventory. Do not move retry loops into the domain or introduce queues/partitioning from this single shared-runner measurement. Repeat on controlled hardware and define retry/time budgets before adopting a policy.

### T3.5 — Authenticated HTTP boundary — IMPLEMENTING; end-to-end POC VERIFIED

- [x] Fastify 5 transport adapter with Zod runtime schemas, bounded request body and stable sanitized error envelopes.
- [x] Authentication runs before body parsing. The server injects the actor; client-supplied player/capability fields are rejected.
- [x] Strict command validation: safe-integer versions, 16 KiB body limit, JSON media-type enforcement, malformed/oversized body handling and bounded actor IDs.
- [x] Mounted Better Auth HTTP handler routes under `/api/auth/*`, including cookie propagation.
- [x] Added Better Auth 1.7.31 runtime POC with a dedicated PostgreSQL `auth` schema, separate pool/`search_path`, programmatic migrations, session lookup and idempotent shutdown. Auth pool errors are explicitly handled.
- [x] Added composed `startAuthenticatedGameServerRuntime`: PostgreSQL migrations complete before listen; HTTP health checks both database pools; shutdown closes HTTP, auth pool and game pool in a controlled order.
- [x] Cookie-authenticated state-changing game commands validate Origin/Referer against Better Auth's trusted-origin policy. Untrusted origins are rejected; requests without browser origin metadata remain available to non-browser clients. Auth endpoints retain Better Auth's own CSRF/origin checks.
- [x] End-to-end PostgreSQL 19 test creates an account over the HTTP auth route, receives a cookie, discovers an interaction, gathers a resource through the authoritative game command, rejects an untrusted origin, signs out and verifies the session is revoked.
- [x] Better Auth session test also verifies that a real PostgreSQL-backed session survives an auth-runtime restart. Tests use isolated disposable schemas and remove only their own game fixtures.
- **Verified:** code/test commit `f08e1a0b7e1da6cbe9338055566d876f23ee22bb`; GitHub Actions run [50873841486](https://github.com/PandaGarry/IDLE-V2/actions/runs/50873841486); strict typecheck/build and **55 tests passed, 0 failed, 0 skipped**.
- **POC boundary, not production approval:** Better Auth email/password is enabled for the isolated proof; email verification/delivery and final login methods remain undecided. The account-to-character mapping is still a server-injected resolver, not a durable game-owned ownership table. Production secrets, CORS/exact origin deployment config, rate limiting, request tracing, API versioning, proxy trust, out-of-band auth migrations and multi-instance startup/recovery remain open. Bearer-token mode is not enabled.
- **Exit:** transport, real cookie-session verification, origin enforcement and runtime lifecycle are verified. Production identity/character ownership and deployment security gates remain open.

### Work discipline and non-goals

- One T3 slice at a time; acceptance criteria and regression tests precede implementation.
- One focused CI run per meaningful slice; fix observed failures, then rerun affected gates.
- No blanket rewrites, speculative abstractions, generic framework expansion or repeated full audits.
- No additional gameplay capabilities, CMS admin UI, map editor, Redis, queues, microservices or distributed simulation until the relevant foundation gates pass.
- Optimize only measured hot paths; correctness, data integrity and clear ownership come first.
- main remains untouched; PR #1 remains Draft until explicitly authorized otherwise.


## Owner decision — one playable character per account — 2026-12-21

**Status: APPROVED DESIGN RULE; PostgreSQL ownership and bounded authenticated HTTP integration VERIFIED; offline settlement NOT IMPLEMENTED.**

- One account may create one playable character.
- Character selection shows three slots: one available slot and two empty locked slots.
- The two locked slots are presentation/reserved capacity only; they are not characters and cannot accrue offline progress or receive rewards.
- Only the single owned character can be played and progressed. No character switching or parallel character progression is allowed under the current policy.
- Offline simulation and reward settlement must be scoped to that one character, with bounded time, deterministic results, and idempotent settlement.
- Server-side ownership and database constraints must enforce the rule; UI-only restrictions are insufficient.
- Unlocking the other slots, future multi-character support, character deletion/recreation/transfer and exceptional support flows remain undecided and are not to be implemented speculatively.

### T3 implementation outcome and remaining work

The account/game-player/character identity boundary, durable ownership, atomic/idempotent creation, server-side resolution and authenticated account routes are implemented and covered by the bounded PostgreSQL integration proof recorded below. The remaining T3 work is:
1. Begin the Platform Foundation content-pipeline/CMS proof described in Stage 1; do not implement offline settlement before a real Idle activity contract exists.
2. Keep production authentication/deployment hardening separate from this ownership proof.

The design decision and implementation status are recorded in the Game Design Bible and technical architecture. The 57-test PostgreSQL 19 CI evidence below supersedes the earlier 55-test Better Auth-only proof for the composed account/character flow.

## T3.6 — Account character ownership foundation — VERIFIED (bounded integration proof)

**Owner policy:** one created/playable character per account now; three stable UI slot positions, with slot 1 available and slots 2–3 empty/locked. Future multi-character support remains possible in the schema but is not enabled.

### Implemented
- Added `packages/world-domain/migrations/0002_account_characters.sql`: game-owned account records, a three-position character slot index, default per-account character limit of one, unique `(owner_account_id, slot_index)`, and a database trigger enforcing the configured limit.
- Added `PostgresCharacterRepository`: account-scoped slot projection, transactional character creation under a locked account row, server-side character identity resolution, and a future expansion path when an explicitly changed account limit permits more than one character.
- Wired the repository into the game PostgreSQL runtime and authenticated HTTP composition. The server applies the character migration as part of runtime startup.
- Added authenticated account slot read/create endpoints. The client supplies only a display name; account/player/character identity is resolved and owned server-side.
- Better Auth sessions remain valid for accounts without characters. Such accounts can inspect/create their character but cannot execute gameplay commands until the owned character exists.
- The composed PostgreSQL test covers signup → three-slot view → gameplay denial before creation → creation → idempotent repeated creation → gameplay access → sign-out/revocation.

### Verification
- Repository-only PostgreSQL proof: commit `f448ea463caa83a9311f5c49735c5e2f2686a100`, run [50877595277](https://github.com/PandaGarry/IDLE-V2/actions/runs/50877595277), 57 passed, 0 failed, 0 skipped.
- Authenticated HTTP integration: code commit `fc7715fa840876f17dfe0a22bb4bfeec5f089150`, PostgreSQL 19 CI run [50882909986](https://github.com/PandaGarry/IDLE-V2/actions/runs/50882909986), strict typecheck/build and 57 passed, 0 failed, 0 skipped.
- This is a bounded ownership/authenticated-HTTP proof, not production authentication approval or offline simulation verification.

### Remaining
1. Implement authoritative time and offline progression; settlement must resolve and affect only the authenticated account's owned character, with bounded deterministic and idempotent rewards.
2. Keep production auth/deployment hardening as a separate release gate.

### T3.6 verification evidence update — 2026-12-21
- Initial PostgreSQL ownership proof: code commit `7be18988db870c1b523ffbaf680214752e62f9d3`, run [50877436472](https://github.com/PandaGarry/IDLE-V2/actions/runs/50877436472), 57 passed, 0 failed, 0 skipped.
- Final authenticated HTTP integration including a second independent account: code commit `fc7715fa840876f17dfe0a22bb4bfeec5f089150`, PostgreSQL 19 run [50882909986](https://github.com/PandaGarry/IDLE-V2/actions/runs/50882909986), strict typecheck/build and **57 passed, 0 failed, 0 skipped**.
- Covered: signup, account-only state, three-slot projection, rejection of client-supplied identity, create, idempotent retry, second-account isolation, gameplay access after creation and session revocation.
- Historical intermediate failures were corrected before the final passing commit; they are not open blockers.


## Stage 1 content pipeline — deterministic compiler hardening (VERIFIED)

The next implementation slice is the CMS-independent content pipeline, not offline simulation. The compiler remains the authority for validating authored data and producing immutable bundles; Payload/Strapi are authoring adapters only.

- Replaced the previous non-cryptographic 64-bit fingerprint with SHA-256 content hashing.
- Added strict runtime validation for the compiler input shape, schema version, content version, stable IDs, capability versions, interaction labels and target kinds. Unknown fields and malformed values fail closed.
- Canonicalized interaction ordering by stable ID before serialization and hashing, so database/query ordering does not alter the published content hash.
- Added tests for order-independent hashes, 64-character SHA-256 output, immutable bundle projection, malformed content, duplicate IDs and incompatible capability versions.
- Code commits: `f76eb37ead702e8fba2931b21ece0a6356d10101` and `d41bfe8082abf40df2ce1cc169b0c4bf2713c504`.
- **CI VERIFIED:** run [50896932874](https://github.com/PandaGarry/IDLE-V2/actions/runs/50896932874), code commit `d41bfe8082abf40df2ce1cc169b0c4bf2713c504`; frozen dependency install, strict TypeScript typecheck, build and **59 tests passed, 0 failed, 0 skipped**. The two new compiler cases pass.
- **Not yet delivered:** CMS adapter, full Region/Location/Monster/Item/LootTable graph, manifest/export layout, asset/localization validation, immutable bundle storage/distribution, rollback pointer and runtime consumer.

The next code slice is the typed content graph and manifest/export contract (Region, Location, Monster, Item, LootTable, Locale, Asset), followed by the isolated CMS proof. Payload 4 beta and Strapi 5 Community must run against the same bounded entities, fixtures and CMS-01..18 acceptance matrix, as required by AGENTS.md. The test plan is aligned; actual CMS install/runtime execution remains blocked until an attached shell/Codespaces environment is available.

## Offline progression sequencing gate — DESIGN CLARIFICATION (2026-12-21)

**Do not implement the full Offline Progression engine yet.** The current gameplay domain has only a small gathering proof; it does not yet define player-authorized Idle assignments, activity duration/costs, interruption/completion rules, resource regeneration, risk/reward, or the approved offline-safe subset. A generic catch-up engine now would have no representative mechanics to execute and would likely need redesign.

### What may be prepared before mechanics exist
- Keep time and RNG as explicit runtime ports when a real consumer is introduced; do not add a background accrual loop or a speculative scheduler.
- Preserve durable timestamps and server-owned character identity already established by the account/runtime boundary.
- Define the future simulation boundary as a bounded deterministic evaluation of a character/activity snapshot plus elapsed time and a pinned content version, returning a proposed state delta and an auditable report.
- Keep simulation pure; persistence applies the result transactionally with request-level idempotency. The runtime must not call CMS during a simulation.

### Required order
1. Define the first Idle-capable activity and its player-authorized assignment contract.
2. Implement its online domain transition and deterministic tests first.
3. Extract/share the same domain rules through an offline evaluator; do not create a second set of reward formulas.
4. Add bounded elapsed-time handling, deterministic RNG inputs where required, explicit caps and transparent reports.
5. Persist settlement atomically and idempotently for the single server-resolved character.
6. Add further activity handlers one at a time as their domain mechanics are implemented and tested.

**Extension model:** the offline orchestrator coordinates registered, versioned activity evaluators; each evaluator owns its domain-specific simulation rules. New gathering/crafting/training handlers are added alongside their online mechanics, not by rewriting the orchestrator. Active combat, quests, unknown exploration and group actions remain excluded unless separately designed and approved.

**Exit condition to start implementation:** at least one concrete Idle activity contract, online transition, state ownership, reward semantics and representative deterministic test fixtures exist. Until then offline settlement remains NOT STARTED.

### T3.6 account-character HTTP integration — VERIFIED (bounded integration proof)

The durable ownership slice previously recorded above is now being connected to the authenticated application boundary.

- Added the game-owned PostgreSQL character repository to the PostgreSQL runtime composition. The HTTP server receives the same repository instance/pool used by the game runtime.
- The authenticated runtime automatically includes the ordered `0002_account_characters` migration unless the caller explicitly supplies that migration ID. Better Auth continues to own its isolated `auth` schema; character ownership remains in the game schema.
- Better Auth session resolution now preserves the authenticated `accountId` even when no character exists. When a character exists, the server resolves and adds its owned `playerId`; the client cannot supply either identity.
- Added `GET /v1/account/characters` and `POST /v1/account/characters`. The create body accepts only `displayName`; strict schema validation rejects client-supplied account/character identifiers.
- Gameplay interaction routes require a resolved `playerId`; an authenticated account without a character receives `409 CHARACTER_REQUIRED`, while account/character management remains available.
- The composed Better Auth → PostgreSQL → account slots → create character → gameplay path is covered by an expanded PostgreSQL integration test. It checks the three-slot projection, gameplay denial before creation, rejection of an injected accountId and access after server-owned character creation.
- The runtime resolver is assigned after game composition and before the HTTP listener is exposed, so it resolves against the durable character repository rather than a test/injected fake mapping.

**CI VERIFIED:** final code commit `fc7715fa840876f17dfe0a22bb4bfeec5f089150`; PostgreSQL 19 GitHub Actions run [50882909986](https://github.com/PandaGarry/IDLE-V2/actions/runs/50882909986): frozen dependency install, strict TypeScript typecheck, build and **57 tests passed, 0 failed, 0 skipped**. The run includes the composed signup → account slots → create → idempotent retry → gameplay path, locked-slot checks and a second account proving ownership isolation. Earlier repository-only verification remains recorded above.

**T3.6 exit:** durable account/character ownership and the bounded authenticated HTTP path are verified. Offline progression and production authentication/deployment are separate future milestones.


## Nakama/Godot/CMS proof — evidence reconciliation (2026-12-22)

**Статус: IN PROGRESS / runtime proof NOT VERIFIED.** Повторно сверены файлы рабочей ветки `experiment/nakama-godot-cms`. Nakama image builder действительно запускает `test:content`, `build:content` и TypeScript `build`; в runtime tsconfig присутствует `"types": []`, добавленное после ошибки TS2688. Это подтверждает наличие исправления в файле, но само по себе не подтверждает успешный повторный CI.

### Зафиксированные факты конфигурации
- Nakama server image: `heroiclabs/nakama:3.43.0`; runtime dependency `nakama-common#v1.50.0`; TypeScript 5.9.3.
- Nakama DB: CockroachDB `v25.4.24`, отдельный volume. Это осознанный выбор совместимый с официально рекомендуемым/официально поддерживаемым вариантом Nakama; PostgreSQL в документации Heroic Labs обозначен как неофициальный вариант для development. Payload имеет собственный PostgreSQL `17.12-alpine` и отдельную БД. Источники: https://heroiclabs.com/docs/nakama/getting-started/install/linux/ и https://heroiclabs.com/docs/nakama/getting-started/architecture/.
- CMS image строится на Node `24.22.3-alpine`; Payload config содержит custom publish endpoint, проверку роли admin, shared compiler и вызов Nakama RPC. Это пока статически прочитанный код, не подтверждённый работающий CMS→Nakama путь.
- Godot project заявляет Godot 4.x и подключает Nakama autoload. Официальный Godot SDK поддерживает Godot 4.0+, но фактический импорт/запуск именно этой копии SDK ещё не доказан: https://github.com/heroiclabs/nakama-godot.

### Проверки и ограничения доказательств
- Dockerfile содержит запуск unit-тестов content compiler до сборки runtime; package script использует Node test runner.
- Последний ранее известный CI run `50910279644` завершился FAILURE на TypeScript compile (TS2688: отсутствует типизация `require-from-string`); image build/start были пропущены. Исправление `types: []` присутствует в текущем файле ветки, однако новый успешный run для точного HEAD этой ветки ещё не подтверждён. Не считать TS compile исправленным до CI evidence.
- Не подтверждены: Nakama image build/start/health, Payload clean build/migrations/admin bootstrap, publish endpoint, Godot SDK import and runtime, real client login/character/gather, persistence after service restart, concurrency/idempotency, negative security tests.
- Compiler unit tests не равны интеграционным тестам. Наличие recipe/quest/enemy в content schema не означает реализованные craft/quest/combat mechanics.

### Следующий ограниченный пакет работ
1. Получить CI evidence по точному HEAD ветки после TS config correction; исправлять только конкретные ошибки.
2. Довести один реальный vertical loop: Payload author/publish → immutable bundle active in Nakama → Godot authenticate/bootstrap → gather → logout/login → persisted state.
3. Проверить authoritative ownership, duplicate command under concurrency, invalid/stale content version, forged reward, restart persistence и unauthorized publish.
4. Только после этого расширять proof на crafting/quest/combat; сначала реализовать механику на сервере и тестировать, а не засчитывать одни лишь content definitions.
5. Сверить Storage Engine concurrency/atomicity с фактическими тестами; не полагаться на optimistic retry как на доказательство multi-object transaction.

No production approval, no merge, no main changes. Existing verified Game Core results remain separate from this experiment.


## Runtime content-integrity gate (2026-12-22)

The Nakama runtime now independently recomputes SHA-256 over the same canonical JSON representation used by the shared compiler before accepting any bundle through `content.publish`. It strips the supplied `contentHash`, canonicalizes object keys and stable array keys, calls Nakama's built-in `nk.sha256Hash`, and rejects mismatches. This avoids trusting a well-formed 64-character hash supplied by the publisher without checking the actual payload. The API is present in the pinned Nakama Common `v1.50.0` type definition and documented by Heroic Labs: https://heroiclabs.com/docs/nakama/server-framework/typescript-runtime/function-reference/.

The integration smoke now submits a deliberately modified bundle with the original hash and expects Nakama to reject it before the normal CMS publication path. Code commit: `09fb7b67513cafde1bdffa0d66e7defdd88ef5e6`; smoke-test commit: `117fda523e379154bc2c8215c07ea17b91b61b03`.

CI run `50912150574` (run #98, commit `09fb7b6`) has passed Compose validation, TypeScript runtime compilation and Nakama image build; isolated database startup succeeded and readiness is still running at the time of this note. The exact smoke-test commit has its own run `50912150574` only if its head is included; otherwise use the later run attached to `117fda5`. Do not record the end-to-end test as passed until the run's CMS publish, gameplay smoke and restart-persistence steps all complete successfully.


## Server-authoritative vertical mechanics — implementation status (2026-12-22)

The Nakama runtime now contains concrete handlers registered through `game.execute` for gathering, adjacent-location travel, recipe crafting, quest acceptance/claim, enemy encounters/attacks/retreat, and consumable healing. The handlers derive item IDs, quantities, recipe inputs/outputs, quest rewards, enemy stats and effects from the active server-published bundle; the client submits intent/IDs, not reward values. Inventory mutations validate finite positive integer quantities, aggregate repeated item requirements before checking/removing, and enforce item stack limits. A player/world/receipt storage retry wraps each command transition; this still requires real concurrent integration evidence and is not yet a proof of transactional semantics.

The existing stack smoke scenario already exercises the expanded journey: first-admin registration, content authoring/publish, tampered-hash rejection, character creation, forged reward payload, duplicate gather retry, gathering for a quest, quest claim, crafting, travel, combat, consumable healing, service restart and persistence with CMS offline. It now matches the runtime command contract. These are implemented test steps, not passed outcomes until CI run #100 (or a later run on the latest runtime commit) completes every stage.

Known boundary: quest objectives currently use inventory possession checks and claim rewards without consuming objective items; combat is a compact turn-based PvE proof, not a full combat/AI system. No multiplayer combat, progression balancing, death/respawn policy, quest chains or offline simulation is claimed.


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

**This decision supersedes the earlier CockroachDB-only recommendation and the historical Cockroach listener experiments recorded above.** Those notes explain the previous implementation attempts; they are not the active stack choice.

The stack proof is being changed from two database servers to **one PostgreSQL 17.12 server**. This is not a decision to put every service into one shared schema: Nakama receives its own `nakama` database and dedicated `nakama` login role; Payload receives its own `payload` database and dedicated `payload` login role. They share the PostgreSQL server process, backup/monitoring endpoint and operational lifecycle while retaining separate database ownership and migrations.

Evidence review: Heroic Labs staff explicitly confirmed PostgreSQL is officially supported by Nakama (forum clarification dated 2025-01-22), and the current Heroic Cloud architecture describes PostgreSQL as the game-data database. Some installation/configuration pages still retain CockroachDB-centric wording, so the experiment must validate the exact pinned Nakama 3.43.0 image with PostgreSQL 17 rather than treating a documentation statement as sufficient. Payload's official PostgreSQL adapter uses Drizzle and node-postgres.

Implementation on this branch replaces the CockroachDB and separate Payload PostgreSQL containers with one `postgres:17.12-alpine` service. A first-initialization script creates the two service roles and databases; Nakama migrations run against `nakama`, Payload uses `payload`. No database port is published to the host by default. CI now waits for both databases on that one server before starting Nakama and Payload.

Acceptance gates added/retained: PostgreSQL container health; both role/database readiness checks; Nakama migration and health; Payload startup; CMS publication into Nakama; Godot import and runtime; gameplay scenario; CMS-offline and Nakama-restart persistence. Until these pass, shared PostgreSQL is an implemented candidate configuration, not a verified compatibility result. If PostgreSQL 17 exposes a pinned-version Nakama incompatibility, record the exact failure and test a supported PostgreSQL version before reverting to CockroachDB.


### Single-PostgreSQL CI correction log (2026-12-22)

- Runs #131–#133 exposed a Compose YAML healthcheck declaration error; fixed by using the required `CMD` test form.
- Run #140 passed Compose validation and Nakama TypeScript compilation, then failed the Nakama image build because Compose resolved the build context differently from the direct builder step. The Nakama and CMS build contexts were made explicit as `./experiments/nakama-stack`; run #143 is queued to verify this correction.
- Database readiness now executes real SQL queries against both service databases rather than relying only on `pg_isready`, which can report server readiness without proving the target database/role is usable.
- No PostgreSQL 17 + Nakama 3.43 runtime migration or Payload runtime startup result is yet verified.


### Shared PostgreSQL CI checkpoint (2026-12-22)

Run #150 `50914802453` is the first run using the corrected Compose-relative paths (`context: .`, `nakama/Dockerfile`, `cms/Dockerfile`) without overriding the Compose project directory. Compose validation and Nakama TypeScript runtime compilation passed. The pinned Nakama image build is in progress; database startup and all later gates have not yet been reached. Run #152 `50914816904` is a duplicate verification triggered by the README update and has reached the same build step. Do not interpret the green first two steps as PostgreSQL compatibility or E2E success.


### PostgreSQL single-server integration checkpoint — run #152 (2026-12-22)

Workflow run `50914816904` has passed: Compose validation, Nakama TypeScript compilation, pinned Nakama image build, PostgreSQL container startup, SQL-level readiness checks against both `nakama` and `payload` databases under their dedicated roles, and Nakama service startup/migration command. The Nakama health endpoint check is still in progress in the latest snapshot. This is the first runtime evidence that one PostgreSQL 17.12 server can host both service databases and that the pinned Nakama image can be launched against its dedicated PostgreSQL database. It is not yet evidence of completed Nakama health, Payload startup, Godot import, CMS publishing/gameplay or persistence after restart.


### Nakama on PostgreSQL — migration proof and startup correction (2026-12-22)

Run #152 `50914816904` reached the real Nakama startup on PostgreSQL 17.12. Nakama reported the database server version as PostgreSQL 17.12, successfully applied all 20 migrations, and a subsequent startup attempt reported zero pending migrations. The server then exited with the explicit configuration error `Name must be 1-16 characters` because the configured node name `idle-nakama-proof` exceeded Nakama's 16-character limit. This is not a PostgreSQL compatibility failure. The Compose node name is now shortened to `idle-proof` in commit `5b407a24b765691be49411e3fb48e21431d5e387`. Next CI must confirm Nakama health and continue to Payload/Godot/gameplay gates.


## Целевой T3 и план полной разработки игры — Nakama + Godot + Payload (2026-12-22)

**Статус: PLANNING BASELINE / CONDITIONAL ON OWNER ACCEPTANCE OF THE LOCAL STACK TEST.** Владелец сначала завершает текущий локальный тест Payload Admin и Godot/Nakama на ПК. До явного положительного решения не переносить существующие системы, не менять production baseline и не выполнять необратимую миграцию. Подготовка архитектуры и планирование продолжаются в изолированной ветке.

### Продуктовая цель
Создать долгосрочную online RPG в Этелии с общим живым миром, одним основным персонажем на аккаунт (три визуальных слота, два закрыты до отдельного решения), взаимосвязанными Idle и Active режимами, исследованием, ремеслом, экономикой, тактическими боями, социальными системами и влиянием игроков на поселения и регионы. Инновационность достигается качеством систем и их связей, а не количеством несвязанных механик.

### Непереговорные архитектурные правила
1. **Один источник истины для каждой категории данных.** Nakama — авторитетное игровое состояние и исполнение игровых команд; Payload — черновики/авторинг/публикация контента; Godot — отображение и локальное presentation state. Клиент не является авторитетом для наград, инвентаря, экономики, владения, RNG или результатов боя.
2. **Три системы — единая платформа.** Общие версионированные контракты, stable IDs, schema validation и генерация/проверка типов. Не копировать бизнес-правила в Godot или CMS.
3. **Content-driven, not content-executable.** Payload описывает мир и конфигурацию поддерживаемых механик. Он не исполняет произвольный код, не рассчитывает награды и не пишет игровые сейвы. Nakama загружает проверенные immutable bundles; runtime не обращается к CMS на каждом действии.
4. **Механика реализуется один раз.** Новая возможность: domain/runtime capability в Nakama → декларативная конфигурация/контент в Payload → presentation/interaction в Godot → общий acceptance/regression набор.
5. **Модульность по игровым доменам.** Player/character, world, inventory/items, gathering, crafting, progression, combat, quests, economy, social и world simulation имеют явные границы и контракты. Не создавать микросервис на каждый домен и не вводить абстракции без реального второго применения.
6. **Безопасность по умолчанию.** Идентичность берётся из проверенной Nakama session; character ownership разрешает сервер; RPC валидирует payload; команды идемпотентны; операции с несколькими объектами имеют явную стратегию конкурентности/компенсации; права CMS ограничены ролями и окружениями.
7. **Стабильная эволюция данных.** Версии схем, content bundles, runtime capabilities и save objects совместимы явно. Публикация нового контента не должна сбрасывать существующий мир или ломать старые сохранения.
8. **Сквозные вертикальные срезы.** Каждая игровая возможность проходит от данных CMS через runtime до UI и тестов. Не закрывать фазу по наличию экранов или заглушек.
9. **Документация живёт в репозитории.** Решения, статус, риски, фактические тесты и следующий gate обновляются в трёх основных документах.
10. **Никаких неподтверждённых заявлений.** CI, headless, локальный desktop QA, security review и production readiness — разные доказательства.

### Этап 0 — условное принятие платформы (OWNER GATE)
- Владелец завершает исправления Gordon и проверяет Payload Admin: первая регистрация администратора, вход, создание/редактирование/публикация Game Content, сохранение после перезапуска.
- Владелец запускает Godot desktop client: вход, создание героя, получение контента, полный тестовый игровой цикл, второй клиент/общий ресурс и повторный вход.
- Инженер устраняет воспроизводимые дефекты, добавляет regression tests и не затирает незакоммиченные изменения другого разработчика.
- Зафиксировать точные commit, версии, команды, логи, результаты и ограничения.
- Проверить: CMS недоступна после публикации, но игра продолжает работать; Nakama restart не теряет состояние; клиенты не могут подделать identity/rewards.
- Отдельно решить, принимается ли Payload как целевой CMS либо его beta/admin UX требует сравнительного Strapi/stable Payload gate.
**Exit:** владелец явно подтверждает переход. До этого Nakama/Godot/Payload — кандидатная платформа; main и прежний baseline не меняются.

### Этап 1 — архитектурная фиксация и производственная основа
- Сверить proof с целевой моделью игры; классифицировать существующие модули KEEP / ADAPT / REWORK / REPLACE / DROP.
- Утвердить domain map, владение данными, RPC/event contracts, content schema, identity/character model, version policy и failure semantics.
- Зафиксировать совместимые версии Nakama, PostgreSQL, Godot, SDK, Payload, Node/pnpm и контейнеров; upgrade policy и dependency/license inventory.
- Подготовить dev/test/staging/prod конфигурации с раздельными секретами и данными; env examples, health/readiness, structured logs, trace/correlation IDs и error taxonomy.
- PostgreSQL topology: текущий proof подтверждает один сервер с отдельными Nakama/Payload databases и roles. Это dev topology, не автоматическое production решение; production isolation, TLS, backups, restore, HA и capacity проходят отдельный gate.
**Exit:** чистое окружение воспроизводимо; миграции и восстановление данных имеют проверяемый путь.

### Этап 2 — фундамент игрового runtime
- Account/session lifecycle, player profile, один активный персонаж и серверно проверяемые character slots; защита от spoofing, brute force, replay и privilege escalation.
- Серверные command handlers, единый envelope, validation, command IDs, idempotency, concurrency/version handling, rate limits и audit trail.
- Durable player/world storage, schema migration, save compatibility, backup/restore strategy.
- Shared world identity, region/location graph, spatial IDs/coordinates, ownership boundaries и world-state lifecycle.
- Error/retry semantics: сетевой сбой не должен незаметно повторять покупку, награду, расход предмета или действие.
- Runtime capability registry и versioned contracts без преждевременного универсального движка.
**Exit:** account → character → authenticated command → persisted state → restart/relogin работает с негативными и конкурентными тестами.

### Этап 3 — полноценная content/admin platform
- Типизированная модель: World/Region/Settlement/Location/Route/Environment/ResourceNode/NPC/Creature/Item/Equipment/Recipe/Quest/Dialogue/Skill/Activity/Event/Locale/Asset и связи.
- Payload collections/globals, relationships, drafts, version history, review/approval, RBAC, audit log и environment separation.
- Authoring UX: формы и редакторы, preview, карта/координаты, визуальные связи, media library, локализация, поиск, bulk operations и проверка зависимостей.
- Publish pipeline: draft → validate → preview → approve → immutable bundle → manifest/hash/changelog → staged rollout → activate → rollback.
- Duplicate IDs, broken refs, missing locales/assets, invalid ranges/weights, incompatible capability versions и unsafe URLs блокируют publish.
- Asset pipeline: provenance/license, dimensions/formats, optimized variants, stable asset IDs и object storage/CDN adapter.
- CMS не пишет player saves и не исполняет gameplay logic. При недоступности CMS опубликованный runtime продолжает работать.
- RBAC: viewer/editor/reviewer/publisher/admin и доменные роли; least privilege, separation of duties и аудит.
**Exit:** редактор создаёт и публикует локацию/ресурс/предмет/квест без правки Godot; Nakama валидирует совместимость и выдаёт bundle; rollback проверен. Новая исполняемая механика требует runtime-кода.

### Этап 4 — Godot game client foundation
- Устойчивая структура сцен, UI design system, navigation/state flow, theme/tokens, input mapping, camera/world rendering, audio, animation и localization.
- Auth/session UX, character creation/selection, loading/error/retry states, reconnect, server projection cache и безопасное хранение сессии.
- Desktop-first UX с масштабированием; input/layout abstraction для будущих mobile builds, но без заявления о пройденном mobile QA.
- Reusable UI: character sheet, inventory grid, item tooltip, quest tracker, interaction prompt, action panel, map, dialogue, combat log, notifications.
- Accessibility/readability: scalable text, contrast, focus navigation, remappable input, clear feedback and reduced-motion options.
- Dev overlay: connection, session, content version/hash, RPC latency, last error, server projection version; без secrets.
**Exit:** клиент входит, восстанавливает сессию, загружает версионированный контент, отображает серверное состояние и корректно обрабатывает ошибки; визуальная QA на ПК.

### Этап 5 — первый законченный вертикальный срез: Вороний Брод
- Пролог и onboarding: прибытие, таверна «Топор и Перо», дальняя ложа, создание героя и первые поручения — согласно канону.
- Связная карта поселения и окрестностей с переходами, точками интереса, NPC и интерактивными объектами.
- NPC/services/dialogue/quest flow; gather nodes; базовые предметы и инвентарь; простые рецепты/ремесло; торговля или ограниченный обмен; экипировка и восстановление.
- Безопасные и опасные области, подготовка к вылазке, противники, понятная система боя и последствий.
- Tutorial cues, журнал задач, награды, прогресс и сохранение. Контент из CMS bundle; значимые действия через Nakama.
- Первая история должна иметь начало, понятную цель, последствия, завершение и осмысленные решения, а не быть набором тестовых кнопок.
**Exit:** новый игрок проходит первую маленькую историю от регистрации до завершённой вылазки; сохранение и негативные сценарии корректны; UI объясняет правила.

### Этап 6 — предметы, инвентарь, экипировка и прогрессия
- Item taxonomy, stack rules, durability/quality/rarity, binding/tradeability, containers, equipment slots, weight/capacity where justified.
- Четыре столпа, derived stats, skills, mastery, specializations, unlocks и respec policy после дизайн/балансных спецификаций.
- XP/progression curves, reward sources/sinks, caps и anti-exploit controls.
- Atomic consume/grant/transfer/equip, concurrency, idempotency, auditability.
- UI: sorting, filters, comparison, tooltips and keyboard/controller navigation.
**Exit:** предметные операции безопасны; прогрессия не ломает ранний баланс.

### Этап 7 — ресурсы, gathering, crafting и экономика
- Resource nodes: capacity/regen/depletion/seasonality/quality/ownership/access/risk.
- Tools, requirements, skill checks, gathering activities and deterministic reward resolution.
- Recipes, ingredients/components, crafting stations, queues, quality outcomes and cancellation/refund semantics.
- Market/vendor/trade, regional supply/demand, sinks/sources, currency controls, price bounds and anti-arbitrage.
- Shared world resources, multi-player concurrency and persistence across content changes/restarts.
- Admin-configurable balance parameters with staged rollout and telemetry.
**Exit:** полноценная производственная цепочка от мира и добычи через инвентарь/ремесло до потребления/торговли; измеримые sinks/sources и exploit tests.

### Этап 8 — combat, creatures, AI и encounters
- Combat model: action economy, initiative/turn or real-time decision, range, status effects, defense, damage, resistance, healing, defeat/recovery.
- Enemy definitions and reusable behavior capabilities; AI state transitions and encounter composition.
- PvE first: solo encounters, elite/boss patterns, telegraphs, loot, quest integration.
- Server-authoritative simulation, seeded/replayable RNG, combat log and deterministic fixtures.
- Godot presentation: animation, readable telegraphs, hit feedback, effects, sound and accessibility.
- PvP только после отдельного anti-cheat, matchmaking, balance и operations design.
**Exit:** encounter можно пройти и воспроизвести; клиент не выбирает исход; бой читаем и поддаётся балансировке.

### Этап 9 — quests, narrative, NPC и world reactivity
- Quest graph/objectives/conditions/rewards, repeatability, branching, fail/abandon and state migration.
- Dialogue conditions, localization, NPC schedules/services, faction reputation and meaningful player-action memory.
- Regional event hooks and world-state projections; narrative authoring and preview in CMS.
- Новые факты лора остаются DRAFT до утверждения владельцем; test fixture не становится CANON.
- Quest/Dialogue tooling and validators in Payload.
**Exit:** цепочка заданий редактируется/публикуется; прогресс переживает bundle revisions; реакция мира причинно понятна.

### Этап 10 — Idle activities and offline progression
**Не начинать до утверждения конкретной Idle activity и её полного online counterpart.**
- Assignment, prerequisites, location/tool/worker constraints, resource budgets, duration/caps, cancellation/interruption.
- Offline elapsed-time trust, clock bounds, server-side catch-up, deterministic inputs, version pinning and reward semantics.
- Повторное использование тех же domain evaluators; никаких дублирующих формул.
- Transactional/idempotent settlement, bounded reports, abuse protection, timezone/clock skew tests.
- UI: assignment, expected outcomes, queue status, claim, interruption and transparent limits.
**Exit:** одна реальная деятельность работает online/offline по единым правилам, с ограниченным catch-up и без повторных наград.

### Этап 11 — social, cooperative и realtime
- Presence, friends, groups/guilds, chat, parties, shared activities and matchmaking только при доказанной ценности.
- Permission/privacy/block/report/moderation, rate limits, abuse reporting, retention and safety controls.
- Co-op encounter/session state, reconnect, authority, disconnect handling and rewards.
- Nakama realtime primitives использовать там, где подходят; durable game state остаётся под явными domain contracts.
- PvP/global chat не добавлять автоматически; каждой поверхности нужен moderation/operations plan.
**Exit:** кооперативная активность работает между клиентами с reconnect и корректными durable outcomes; moderation готова.

### Этап 12 — living world, settlements, regions и долгосрочные системы
- Aggregate/event-driven simulation, не постоянный тик каждого NPC/объекта без необходимости.
- Settlement services, infrastructure, supplies, safety, routes, resource flows and player projects.
- Regional trade, faction relationships, political institutions, world events and consequences.
- Global events с широкими окнами участия, альтернативным восстановлением и без вечной блокировки контента.
- Scheduled transitions, bounded jobs, versioned simulation and observability.
- Большие вторжения/оборона/потеря регионов — после доказательства базовой экономики и социальных циклов.
**Exit:** вклад игроков создаёт наблюдаемые, постоянные и объяснимые изменения; симуляция восстанавливаема и укладывается в бюджеты.

### Этап 13 — production readiness и release
- Security review/threat model, penetration tests, auth/session hardening, secret rotation, abuse/rate-limit review, privacy and data lifecycle.
- Load/soak/concurrency/failure tests по целевой аудитории и SLO.
- PostgreSQL backup/restore drill, Nakama/Payload upgrade/rollback rehearsal, disaster recovery, monitoring/alerting/runbooks.
- Content release governance, staged rollout, compatibility checks, rollback and incident response.
- Build/sign/release pipeline desktop/mobile; crash reporting, telemetry consent and analytics minimization.
- Performance budgets: server RPC, DB/storage, memory, client frame time, load time and network.
- Closed alpha → playtest → balance iteration → beta → release. Не обещать сроки до измерения scope/throughput.
**Exit:** production checklist approved, recovery tested, critical security issues closed, release candidate passes gates and owner authorizes release.

### Definition of Done — каждая функция
Функция завершена, только если зафиксированы player value/design intent; domain invariants and ownership; contracts/schema/versioning; Nakama authoritative handler and persistence; Payload authoring/validation where configurable; Godot UX для success/failure/loading/empty states; localization/assets; unit/invariant/integration/E2E regression tests для success, invalid input, retry, concurrency and restart where relevant; docs/roadmap; performance/security risks. UI mock или RPC stub не является завершённой функцией.

### Cross-cutting T3 gates
- **G0 Design:** player problem, loop, edge cases, balance levers, acceptance examples, canon status.
- **G1 Contracts:** stable IDs, schemas, ownership, permissions, versioning, migration/rollback.
- **G2 Implementation:** Nakama capability, CMS content/config, Godot presentation, telemetry/errors.
- **G3 Verification:** targeted tests, negative/security cases, concurrency/retry, persistence/restart, client QA.
- **G4 Release:** docs, changelog, rollout/rollback, compatibility, monitoring and owner-facing test notes.

### Приоритеты
- Сначала первая законченная область, затем ширина континента.
- Предпочитать вертикальные срезы, связывающие системы, изолированной полировке подсистем.
- Один основной feature stream; параллелить только независимые задачи с чёткими контрактами.
- Не делать production migration, merge, destructive reset, paid-service adoption или canonization без разрешения владельца.
- Не запускать полный CI из-за каждого изменения документации; code changes получают targeted checks, integrated gate — на границах фаз.
- Существующий verified Fastify/Game Core сохраняется как reference до явного решения; никакого автоматического удаления/конверсии.
