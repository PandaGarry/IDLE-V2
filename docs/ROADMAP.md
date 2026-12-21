# IDLE-V2 — дорожная карта разработки

Дата обновления: 2026-12-22  
Рабочая ветка: experiment/nakama-godot-cms (изолированный greenfield proof)  
Основной игровой дизайн: docs/GAME_DESIGN_BIBLE.md

## Текущая стадия

**Переход от исследования исходников к проектированию и реализации вертикального среза.**

Game Design Bible 0.1 создана. Старые репозитории остаются read-only. Работа ведётся в отдельном IDLE-V2. PR #1 остаётся Draft; main не изменён и не объединяется без отдельного решения владельца.


## Эксперимент Nakama + Godot + CMS — IN PROGRESS (2026-12-22)

Владелец попросил переоценить backend/client stack с чистого листа, не исходя из уже начатого Fastify/Game Core. Создана отдельная ветка `experiment/nakama-godot-cms` от `audit/source-repositories`. Цель — полноценный локальный vertical proof Nakama как возможной основы game backend, Godot 4.x как клиента и CMS как источника авторского контента. Существующие ядро, ветки, PR и main не изменять; никакого автоматического переноса/удаления/merge.

**Текущий статус:** ветка создана; архитектурное направление, сценарий и acceptance gates зафиксированы. Начальный scaffold уже добавлен: Docker Compose (Nakama 3.43.0 + PostgreSQL 17.12), TypeScript runtime module (nakama-common 1.50.0), Godot 4.8 project and minimal login/character/gather UI, local runbook. Payload/Strapi runtime integration, CMS content import, immutable bundle consumption, SDK install and automated tests remain incomplete. Compose validation в GitHub Actions прошла. Первый compile gate выявил отсутствие git в Alpine builder при установке nakama-common из GitHub; Dockerfile исправлен, InitModule приведён к официальному entrypoint contract. Предыдущая попытка pull Nakama image получила registry HTTP 429; CI теперь имеет ограниченные retries. Новый run ожидает выполнения. Успешный TypeScript compile, Nakama image build/start, Godot import/runtime и E2E пока не подтверждены. В этой сессии нет отдельного shell/Codespaces runtime. Scaffold считается IMPLEMENTED IN REPOSITORY / PARTIALLY CHECKED / NOT VERIFIED.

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

## Reuse-first engine and framework evaluation

**Статус: PARTIAL DECISION — Colyseus selected for an isolated realtime integration proof; persistent core replacement and production adoption are not approved.**

The project must not assume that every platform/game-runtime primitive needs to be implemented from scratch. Before expanding the custom runtime, evaluate mature open-source engines and game-backend frameworks against the actual IDLE-RPG requirements. Reuse is preferred when it reduces proven engineering scope without surrendering domain ownership, data portability, security, or long-term maintainability.

### Separate the categories
- A client/game engine (rendering, scenes, input, animation, audio, UI) is not the same thing as an authoritative game backend.
- A multiplayer/backend framework (sessions, rooms, realtime state sync, matchmaking, presence, social features) is not automatically a replacement for our domain model, economy, inventory, progression, content pipeline, or persistence guarantees.
- A general-purpose ECS/runtime library is not automatically a complete game engine or persistent-world architecture.
- CMS/content authoring and publishing remain separate from runtime execution.

### Initial candidates for evidence-based comparison
- **Nakama** — evaluate as a game backend for identity/session integration, authoritative logic, realtime/social services, storage and operational model. Verify exact current edition/license and whether its persistence/runtime boundaries fit our existing PostgreSQL/domain architecture.
- **Colyseus** — evaluate for TypeScript/Node authoritative realtime rooms, state synchronization, matchmaking and reconnection. It may be a focused realtime layer, not necessarily the persistent idle-world core.
- **Godot** — evaluate only if a native/2D/3D scene-based client is justified. It is a full client engine, not a drop-in replacement for the server-authoritative domain backend.
- **Phaser** — evaluate for a browser-first 2D presentation/game client if canvas rendering, scenes, input and animation exceed what a conventional React interface should own.
- **Bevy** — retain as an exploratory option only if a Rust/ECS-heavy simulation or native client becomes a concrete requirement; adopting it would introduce a substantial language/runtime boundary.
- **Existing IDLE-V2 core** — retain as the baseline comparator; it already contains bounded proofs for authoritative PostgreSQL transactions, idempotency, account/character integration and deterministic content compilation.

### Preliminary technical findings — 2026-12-22 (STATIC REVIEW; no adoption approved)

#### Godot as the presentation/game client

Official Godot 4.5 documentation confirms a full cross-platform 2D/3D engine under the MIT license. It provides scene-based authoring, rendering, input, animation, audio and export workflows. It is technically capable of implementing a 2D client, an isometric/2.5D presentation (2D gameplay and sprites combined with 3D environments/camera, or a fully 3D scene presented with constrained perspective), and a fully 3D client. “2.5D” is a design/rendering arrangement, not a separate engine limitation.

Relevant official references checked 2026-12-22:
- Godot 4.5 introduction and platform scope: https://docs.godotengine.org/en/4.5/about/introduction.html
- Godot renderers and platform support: https://docs.godotengine.org/en/4.5/about/list_of_features.html and https://docs.godotengine.org/en/4.5/tutorials/rendering/renderers.html
- Web export and mobile caveats: https://docs.godotengine.org/en/4.5/tutorials/export/exporting_for_web.html
- Headless server/export and resource stripping: https://docs.godotengine.org/en/4.5/tutorials/export/exporting_for_dedicated_servers.html
- Command-line execution and CI export: https://docs.godotengine.org/en/4.5/tutorials/editor/command_line_tutorial.html
- License and third-party notices: https://docs.godotengine.org/en/4.5/about/complying_with_licenses.html

Important constraints:
- Forward+ is the feature-rich desktop renderer; Mobile targets mobile/desktop; Compatibility is the broadest low-end/web-oriented option. Renderer choice is a product/platform decision and must be tested on actual target devices.
- Godot Web export uses WebAssembly and has material CPU/GPU/loading constraints on mobile browsers; native Android/iOS builds are expected to perform significantly better than Web exports. The 4.5 renderer matrix also documents that Forward+ is not supported for Web. If browser access is a hard launch requirement, a representative Web build is an early gate, not a late packaging task.
- iOS users cannot run the native Godot editor according to the system requirements. A phone-only authoring workflow is therefore not a realistic substitute for a desktop editor; source changes can still be reviewed through GitHub, but scene inspection and visual QA need a real Godot runtime/editor environment.
- Headless Godot is useful for automated import, validation, tests and dedicated-server exports. It does not prove visual correctness, frame pacing, touch ergonomics or GPU behavior.
- MIT applies to Godot engine code; every imported model, texture, font, sound, plugin and other third-party asset retains its own license/provenance obligations.

#### Godot integration boundary proposed for IDLE-V2

Godot should be evaluated as a replaceable client/presentation layer, not as the owner of authoritative player/world state. It should consume versioned API contracts and published immutable content bundles. The existing TypeScript/PostgreSQL game domain remains the authority for account identity, the one-character-per-account rule, inventory/economy/progression, transactions, idempotency, world state and future offline settlement.

Proposed direction if the proof passes:
- Godot owns scenes, cameras, input, animation, audiovisual presentation, client-side navigation and presentation-only state.
- The server owns all valuable state and validates every command; the client sends intent, never authoritative rewards, inventory totals, character identity or final combat/economy outcomes.
- Keep a transport adapter between Godot and the existing HTTP/API boundary. Do not let GDScript/C# scenes issue SQL or duplicate domain rules.
- Define a stable API/content contract independent of the client engine so a browser UI, Godot client or future client can coexist without duplicating game logic.
- Use CMS-produced immutable content bundles as the data source for world/entity presentation. CMS remains authoring/control plane; it is not queried per frame or used as a gameplay server.
- Avoid moving the existing TypeScript domain into Godot merely because Godot can run headless. That would create a second authoritative implementation and weaken the current verified transaction/auth boundary.

#### 2D / 2.5D / 3D decision

Godot can support all three directions, but choosing 3D is not automatically a productivity saving. 3D introduces asset production, rigging, animation, camera, lighting, collision/navigation, optimization and device-compatibility work. 2.5D can provide depth and spatial presentation while constraining camera, movement and art scope. A browser-first UI and a native Godot client are not mutually exclusive if both consume the same server contracts, but they are two presentation surfaces with ongoing QA cost.

No visual style, camera model, movement model, target renderer, platform priority or 3D scope is approved by this technical evaluation. Those are game/product decisions and should be derived from the Game Design Bible and the intended first playable slice rather than selected because an engine supports them.

#### Backend candidates — fit against the current proof

- **Nakama** is a broader game backend with identity/social/storage/realtime capabilities and custom server logic in TypeScript/JavaScript, Go and Lua. Its authoritative multiplayer mode validates and broadcasts gameplay through server runtime code and fixed-tick matches. This is valuable if we need its integrated social/realtime ecosystem, but adopting it would require proving that existing Better Auth/account ownership, PostgreSQL transaction semantics, idempotency receipts, content bundles and current domain contracts can be retained or cleanly adapted. It is not a reason to discard the existing domain core. Official references: https://heroiclabs.com/docs/nakama/getting-started/ ; https://heroiclabs.com/docs/nakama/concepts/multiplayer/authoritative/ ; https://heroiclabs.com/docs/nakama/server-framework/introduction/ .
- **Colyseus** is a focused Node.js/TypeScript authoritative realtime framework. Server-owned room state is mutated on the server and synchronized to clients; its room model is naturally suited to bounded live sessions, lobbies and shared realtime interactions. Rooms are ephemeral by default and persistent data must be stored separately. Its current Godot SDK is marked Alpha in the official platform matrix; this is a maturity risk for a production Godot client integration. Colyseus should therefore be tested only if the game slice requires live shared state/rooms, not inserted into the persistent idle core pre-emptively. Official references: https://docs.colyseus.io/ ; https://docs.colyseus.io/state ; https://docs.colyseus.io/faq ; https://colyseus.io/framework/ .
- **Existing IDLE-V2 core** already has bounded proofs for PostgreSQL authoritative transactions, idempotency, account/character ownership and content compilation. Those guarantees are directly aligned with persistent idle-world requirements. Any candidate must pass the same baseline acceptance scenarios; feature count or vendor benchmarks are not a substitute.

#### Recommended evaluation sequence (not an adoption decision)

1. Keep the current TypeScript/PostgreSQL core as the authoritative baseline. Do not migrate or remove verified code.
2. First build a thin Godot client proof that logs in through the existing auth boundary, loads the server-resolved single character, reads a world/content projection and submits one existing authoritative interaction. Verify that a modified client cannot select another character or invent a reward.
3. Build one representative scene with the intended camera and art direction. Compare a 2D/2.5D slice and a small 3D slice only if both are credible options; record asset effort, frame behavior, input/touch behavior, load time and actual target-device compatibility.
4. Run the same proof in the intended browser/native targets. For browser, test Compatibility renderer and real mobile browsers early; for mobile native, test exported Android/iOS builds on actual devices.
5. Evaluate Nakama and Colyseus separately against the existing baseline only for requirements not already met. Use the same account/character, authoritative command, duplicate retry, concurrent action, persistence/reload and deterministic-fixture scenarios. Add a realtime-room scenario only if the gameplay slice requires it.
6. Make a decision only after the proof reports implementation effort, operational cost, compatibility, data portability, security and exit path. No benchmark or feature comparison alone authorizes replacement.

**Current assessment:** Godot is the preferred candidate for the presentation client; Colyseus is selected for an isolated realtime integration proof only; the existing TypeScript/Fastify/PostgreSQL Game Core remains authoritative. Nakama is not selected for this iteration because of its production database and identity-boundary mismatch with the current foundation. No runtime integration, local installation, benchmark or visual QA has yet been completed.

### Backend framework decision — Colyseus selected for isolated proof (2026-12-22)

**Decision:** use Colyseus as the preferred additional realtime framework for the next isolated integration experiment. Do not replace the existing TypeScript/Fastify/PostgreSQL Game Core. Nakama is not selected for this iteration.

Reasoning:
- The existing IDLE-V2 core already provides the persistent authoritative boundary, PostgreSQL transactions, idempotency, account/character integration and Better Auth POC. A replacement must provide a material benefit over these verified slices, not just a larger feature catalogue.
- Colyseus is TypeScript/Node.js-native and its current documentation describes PostgreSQL integration through Drizzle. Its rooms are ephemeral by default and durable state must be stored separately. This fits a narrow realtime/session role while the existing Game Core remains the sole owner of persistent game state.
- Nakama is a more comprehensive game backend, but current Heroic Labs documentation identifies CockroachDB as its canonical/required production database and PostgreSQL as unofficial for development environments. It also brings a separate account/session model. That is an avoidable database and identity boundary for the current PostgreSQL-first architecture.
- Colyseus Godot SDK is currently marked beta by its official documentation. Treat this as a proof risk, not as a production-ready guarantee. Verify exact SDK version, Godot compatibility and reconnect behavior. A thin native WebSocket transport adapter is a fallback only if the SDK blocks the proof.
- Colyseus is not a persistent idle-world engine. If the first actual gameplay slice does not require live rooms, remove it from the final stack rather than keeping an unnecessary service.

Authoritative ownership for the experiment:
- Existing Game Core + Fastify: identity boundary, domain rules, validated commands and authoritative outcomes.
- Existing PostgreSQL repositories: only durable player/world state.
- Colyseus: ephemeral live-room coordination and state projection only; no independent character, inventory, economy, reward or save ownership.
- Godot: client presentation and input; no authoritative game rules.
- Payload 4 beta: isolated authoring/export POC only, subject to the existing Payload 4 vs Strapi 5 same-scope CMS comparison.
- Existing content compiler: validation, canonicalization, content hash/version and immutable bundle contract.

The Nakama decision can be reopened only if a later requirement makes its integrated social/game-backend capabilities materially valuable and a bounded proof demonstrates a supportable production database path, identity mapping, data ownership and migration/exit strategy.

### Isolated integration branch and first vertical proof

Create a separate branch from the current documented working-branch HEAD: `experiment/platform-integration`. Keep all integration dependencies, service configuration, Godot client files, CMS POC wiring and test fixtures isolated from the existing foundation branch. Do not merge the experiment or change main without explicit owner approval.

The first local proof is deliberately bounded:
1. Reproducible local infrastructure via Docker Compose for PostgreSQL and the selected service(s), with separate databases/schemas and no production credentials or player data.
2. Existing Fastify/Game Core starts against PostgreSQL, applies its existing migrations and exposes its current authenticated proof routes.
3. Godot 4.x opens a representative minimal scene, connects to the existing API and displays the server-resolved single character plus a content-driven world/location projection.
4. Payload 4 beta and Strapi 5 Community use the same bounded CMS model/fixtures/acceptance matrix already defined in CMS_POC_PLAN; the selected CMS exports through the existing compiler to a versioned immutable test bundle. No CMS request is made in a gameplay tick.
5. Colyseus starts as a separate TypeScript service. A verified identity/session bridge is required before room access. The room may expose ephemeral presence/session state and a server-owned projection; valuable commands still execute through the Game Core.
6. Demonstrate one end-to-end interaction: Godot intent → authenticated server validation → existing domain command → PostgreSQL transaction/idempotency receipt → updated projection in Godot. Add a live-room join/reconnect check only after identity is safely resolved.
7. Negative cases: forged client account/player/character IDs, forged reward/state, duplicate command retry, room/server restart, CMS unavailable after bundle publication and Colyseus unavailable without loss of durable player state.

Acceptance and evidence:
- Freeze exact Node/pnpm/PostgreSQL/Godot/CMS/Colyseus versions and record OS/Docker versions.
- Provide a single documented local startup sequence, environment example with placeholders only, readiness checks and safe reset limited to the isolated test databases/volumes.
- Run focused server tests, CMS acceptance cases and Godot headless import/validation; visual scene, input and frame behavior require owner-run visual QA on the local PC.
- Record test commands, commit SHA, CI run links, logs, pass/fail/blocked status and known limitations. Do not claim runtime verification until actually run.
- No production auth, deployment, monetization, offline progression, full combat, world-scale simulation or performance/scalability claims are part of this first proof.

### Mandatory evaluation criteria
1. Functional fit against approved gameplay: persistent shared world, Idle progression, occasional active interaction, one character per account for launch, future extensibility, authoritative state and content-driven world.
2. Ownership and portability: PostgreSQL/data export, migration strategy, ability to retain our domain contracts and avoid vendor-specific game rules.
3. Integration cost: TypeScript compatibility, current package/workspace layout, CMS content compiler, authentication boundary, deployment and observability.
4. Correctness: transaction semantics, idempotency, concurrency, offline/time simulation, deterministic tests, versioning and recovery.
5. Scalability evidence: documented limits and realistic load tests for our workload; marketing claims are not acceptance evidence.
6. Security and operations: patch cadence, vulnerability handling, deployment topology, backups, monitoring, upgrades and operational burden.
7. License and governance: exact license of server/client/console/SDKs and transitive dependencies, contribution model, maintenance activity and release maturity.
8. Exit cost: ability to replace the candidate without rewriting game-domain logic or losing player data.

### Decision rule
Do not replace the existing core merely because a framework has more features or benchmarks well in unrelated workloads. Adopt a candidate only when a bounded proof demonstrates a material net benefit, preserves the required domain invariants and data ownership, and passes the same acceptance scenarios as the current baseline. Prefer composing a focused framework around our domain core over replacing the domain core wholesale.

No production dependency, architecture migration, or removal of existing proof code is authorized by this evaluation entry. The selected approach must be recorded here and in the Technical Stack Decision after comparison and proof.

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
