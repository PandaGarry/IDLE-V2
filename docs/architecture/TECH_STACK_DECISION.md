## Целевая архитектура полной разработки — Nakama + Godot + Payload (2026-12-22)

**Статус: TARGET ARCHITECTURE FOR PLANNING; FINAL ADOPTION PENDING OWNER'S LOCAL ACCEPTANCE.** Владелец сначала проверяет Payload Admin и Godot/Nakama на ПК после завершения текущих исправлений. CI proof не заменяет этот gate. До явного принятия не мигрировать baseline, не менять main и не объявлять Payload beta production-ready.

### Разделение ответственности
- **Nakama — authoritative game platform:** identity/session, server runtime, RPC/commands, player/world state, transactions/idempotency, progression, game rules, realtime/social primitives when required. Nakama предоставляет инфраструктурные примитивы, но не готовые RPG-домены: мы проектируем и реализуем игровые правила.
- **Godot — game client:** world presentation, scenes, rendering, camera, animation, audio, controls, UX, local view state and client SDK adapter. Клиент отправляет намерения и показывает серверные результаты; не решает ownership, rewards, inventory, combat outcomes or economy.
- **Payload — content/admin control plane:** authoring, structured data, drafts, review, RBAC, localization/assets, validation, publishing and content operations. CMS не участвует в игровом request path, не выполняет gameplay code и не изменяет player saves.
- **PostgreSQL — persistence substrate:** proof подтверждает один PostgreSQL 17.12 server с отдельными Nakama/Payload databases and roles. Это dev topology, не production решение; production isolation, TLS, backup/restore, HA and capacity проходят отдельный gate.

### Стандартный путь новой возможности
1. Описать player-facing mechanic, domain invariants, permissions, failure and reward semantics.
2. Определить stable IDs и versioned content/command schema; обновить shared validation/contract.
3. Реализовать authoritative capability один раз в Nakama runtime с тестами и server-side persistence.
4. Открыть конфигурационные поля и связи в Payload; CMS публикует immutable validated bundle, не исполняя механику.
5. Godot получает bundle/projection и предоставляет UX/controls; клиент не дублирует доменные формулы.
6. Добавить сквозной тест CMS → Nakama → Godot, включая invalid content, unauthorized action, retry, concurrency and restart where applicable.
7. Выполнить целевые QA, обновить документацию и release/rollback notes.

### T3 execution order
Основной исполняемый T3 находится в docs/ROADMAP.md, раздел «Целевой T3 и план полной разработки игры». Последовательность: (0) owner acceptance; (1) architecture/operations foundation; (2) Nakama runtime foundation; (3) Payload content/admin platform; (4) Godot client foundation; (5) first complete vertical slice in Voroniy Brod; (6) items/inventory/equipment/progression; (7) gathering/crafting/economy; (8) combat/creatures; (9) quests/narrative/NPC; (10) Idle/offline after approved activity contract; (11) social/co-op; (12) living world/settlements/regions; (13) production readiness/release.

После foundation этапов игровые возможности реализуются сквозными vertical slices через все три системы. CMS и Godot не должны месяцами развиваться отдельно от реальной игровой петли.

### Совместимость и масштабирование
- Shared contracts are versioned and validated at authoring, publish and runtime boundaries. Unknown capability/schema versions fail closed with actionable diagnostics.
- Content bundles are immutable and content-hashed; active pointer/rollout/rollback are server controlled. Player saves are not rewritten by routine content publication.
- Stable world IDs are separate from content version IDs. Reconciliation is explicit and tested; text-only updates cannot reset world depletion or player progress.
- Nakama runtime respects sandbox/runtime API and ES5 compilation constraints; no Node filesystem/OS assumptions inside server modules.
- Storage strategy is selected per aggregate/invariant. Do not assume every future query fits JSON storage; prove access patterns, concurrency and indexes before scale. External DB integration must preserve Nakama identity and transaction boundaries and must not create dual sources of truth.
- Godot is presentation-first and server-projection-driven; no CMS SDK or direct DB access in the client.
- Payload roles/publishing use least privilege, review/approval where risk warrants, immutable audit history and environment separation.
- Realtime/social primitives are adopted only for a real player-facing requirement and paired with moderation/privacy/abuse controls.
- One PostgreSQL server is acceptable for local simplicity if operationally sound; production topology follows backup, restore, isolation, HA and measured load requirements.

### Adoption blockers / production gates
1. Owner's first local PC validation of Payload admin and Godot gameplay UX.
2. Payload beta maturity: stable release/security review or documented fallback/comparator decision.
3. Nakama storage/query limits against full RPG domain model, especially large shared-world/market/region aggregates.
4. Production PostgreSQL support matrix and exact Nakama upgrade/migration policy.
5. Backup/restore, observability, security, rate limits, load/soak, deployment and disaster recovery.
6. Full CMS authoring/RBAC/content graph and asset pipeline; current fixture is not the finished content studio.
7. Godot desktop visual/input/reconnect QA; mobile platform support is not yet verified.

No production readiness, HA, scale or security certification is claimed by the bounded proof.


# Технологическая архитектура IDLE-V2

Статус: архитектурное направление APPROVED FOR PLANNING; конкретные библиотеки и версии остаются кандидатами до совместимого proof-of-concept. Дата актуализации: 2026-12-22.


## Решение о greenfield backend/client proof — Nakama + Godot (2026-12-22)

**Статус: APPROVED FOR ISOLATED FULL-STACK PROOF; NOT APPROVED FOR PRODUCTION OR GLOBAL STACK MIGRATION.** На отдельной ветке `experiment/nakama-godot-cms` Nakama проверяется как возможный основной game backend для greenfield IDLE-RPG, а Godot 4.x — как игровой клиент. Этот эксперимент намеренно не зависит от существующего Fastify/Game Core и не должен подстраиваться под его текущие ограничения. Существующий код сохраняется как независимый baseline/reference; никаких удалений или миграций в рамках proof.

Причина пересмотра: предыдущее решение в пользу Colyseus оценивало realtime framework относительно уже созданного PostgreSQL/Fastify ядра, а не сравнивало платформы с чистого листа. Для долгосрочной online RPG Nakama заслуживает проверки как более широкий game backend: accounts/sessions, server runtime, storage, social primitives, realtime/multiplayer, matchmaking, groups, chat, notifications and leaderboards. Colyseus остаётся специализированным realtime-кандидатом и не входит в этот proof.

Официальные актуальные источники, проверенные 2026-12-22:
- Nakama overview/features: https://heroiclabs.com/docs/nakama/getting-started/
- Docker Compose local setup: https://heroiclabs.com/docs/nakama/getting-started/install/docker/
- Storage Engine and ownership/version semantics: https://heroiclabs.com/docs/nakama/concepts/storage/
- TypeScript server runtime and sandbox constraints: https://heroiclabs.com/docs/nakama/server-framework/typescript-runtime/
- Godot 4 client SDK: https://heroiclabs.com/docs/nakama/client-libraries/godot/
- Authentication: https://heroiclabs.com/docs/authentication/
- Server-authoritative multiplayer: https://heroiclabs.com/docs/nakama/concepts/multiplayer/authoritative/
- Database architecture: https://heroiclabs.com/docs/nakama/getting-started/architecture/

Initial proof pins (2026-12-22; not yet runtime-verified): Nakama server 3.43.0; Nakama TypeScript runtime definitions 1.50.0; Godot 4.8 stable; Heroic Labs Godot SDK 3.4.0; PostgreSQL 17.12; Nakama runtime build Node.js 22.23.5. The Godot SDK's compatibility with Godot 4.8 is a hard integration check. Do not silently upgrade one component independently; update the compatibility record and rerun the focused gate.

Important architectural constraints to test, not assume away:
1. Nakama Storage Engine is optimized for owned JSON objects and access permissions. Official guidance discourages custom SQL and custom tables. The proof must test versioned writes, concurrent commands, ownership and idempotency using supported APIs before deciding whether it can safely own character/inventory/world state.
2. Nakama's TypeScript runtime runs in a sandboxed JS VM, compiles to ES5 and cannot access the filesystem/OS. Domain logic and content loading must respect this runtime model; ordinary Node packages/APIs cannot be assumed available inside server modules.
3. Heroic Labs' public materials are inconsistent: some install pages still describe PostgreSQL as development-only, while a Heroic Labs staff response explicitly confirms PostgreSQL is officially supported and Heroic Cloud production architecture uses PostgreSQL. The proof pins PostgreSQL 17.12 and Nakama 3.43.0 and must verify the exact combination before any production decision.
4. Nakama authentication becomes the proof's identity boundary. The Godot client must never choose trusted account/character ownership or reward values. Use server-derived user identity and server-side RPC validation.
5. Nakama is a platform, not a prebuilt RPG domain. Our world rules, item/economy invariants, activities, content schemas, offline policy and balance remain our responsibility.

### Test ownership boundaries

| Concern | Owner in proof |
|---|---|
| Login/session/account ID | Nakama authentication/session |
| Authoritative commands and feature registry | Nakama TypeScript runtime; generic `game.execute` envelope |
| Durable player/world state and idempotency receipts | Nakama Storage Engine; server-only writes and conditional retries |
| Realtime presence/social capability | Nakama built-in services; bounded presence check after core loop |
| Presentation, input, schematic world map and UI | Godot 4.8 + official Heroic Labs Nakama Godot SDK |
| Content authoring/drafts/RBAC | Payload 4 beta first candidate; Strapi 5 Community equal-scope comparator |
| Content schema, cross-reference validation, canonical hash | Shared TypeScript content compiler and JSON Schema |
| Immutable bundle storage and active pointer | Nakama system-owned Storage Engine objects |
| CMS persistence | Shared PostgreSQL 17.12 server, dedicated `payload` database and role |
| Nakama persistence | Same PostgreSQL 17.12 server, dedicated `nakama` database and role; exact compatibility gate pending |
| Legacy Fastify/Game Core | Baseline/reference only; not a dependency of the greenfield proof |

**World/content version boundary:** immutable content bundles are keyed by SHA-256, but shared world state is keyed by a stable `worldId`. Publishing a text/balance-only bundle must not reset depleted nodes. Reconciliation preserves current quantities for unchanged node IDs and item types, initializes new or materially changed nodes, and removes retired node definitions. The proof explicitly verifies this across a live CMS publication.

### Expanded bounded game scenario

Non-canon test fixture based on the established opening. The player arrives in a woodland clearing, creates one adventurer and can travel between two connected locations. The CMS-authored content describes three resource nodes, four items, one recipe, one quest and one enemy. This fixture is explicitly TEST CONTENT and must not silently add world canon.

Required player journey:
1. Godot authenticates through Nakama and receives a server-issued session.
2. Player creates one character; Nakama resolves all trusted identity and character state.
3. CMS authors and publishes a new immutable content version. Nakama validates and stores it; Godot obtains the active bundle through `game.bootstrap`.
4. Godot renders a schematic map and dynamically creates actions from published locations, connections, resource nodes, recipes, quests, enemies and consumables. A separate headless SDK smoke authenticates a second player, creates a character, executes a quest command and verifies state again after Nakama restart.
5. Player gathers berries, herbs and branches; server checks location, resource availability, item definitions and stack limits.
6. Player accepts a supply quest, completes its collect objectives and claims server-computed XP, coins and item rewards.
7. Player crafts a field tonic from the published recipe, travels between connected locations, starts a location-bound PvE encounter, attacks and receives server-calculated damage/rewards, then uses the consumable.
8. Every gameplay action uses the generic command envelope and a unique command ID. Duplicate retries replay the original result; reusing an ID with a different action/payload fails; client-supplied reward values are ignored.
9. Logout/relogin and a Nakama container restart preserve character, inventory, quest, progression, active content version and shared world resource state.
10. CMS is stopped after publication; the already-published game remains playable and the same persisted state is readable.
11. A later CMS publication changes the active content pointer without rewriting old bundles or player saves. Rollback is a pointer switch, not a data rewrite.

### CMS integration gate

Keep the repository's existing equal bounded CMS comparison: Payload 4 beta and Strapi 5 Community must use the same content model, fixtures, CMS-01..18 matrix and immutable export contract. Payload 3 stable remains fallback only under the existing hard-gate rule. The selected candidate must author Region/Location/ResourceNode/Item/Locale/Asset test content, reject invalid references/locales/weights/assets, export a deterministic bundle, and support rollback. Do not let CMS execute gameplay logic or mutate player state.

### Exit criteria and decision

The proof is successful only if a clean local environment can start all services, a real Godot client can complete the full journey, player state survives restart/relogin, server authority/idempotency/security negative cases pass, CMS changes produce a new validated content bundle consumed by the client/runtime, and the operational footprint is documented. Also record friction: Godot SDK compatibility, Nakama TypeScript runtime constraints, storage/query limitations, database support, admin UX, deployment/backup/upgrade complexity and license. If the core loop requires extensive workarounds or storage semantics cannot satisfy game invariants, reject Nakama before building the full game on it.

This decision supersedes the Colyseus selection **only within this isolated greenfield experiment**. It does not globally approve Nakama, delete the Colyseus research, replace the existing verified core, or authorize a production migration. No merge to main without explicit owner approval.

## Назначение и архитектурная позиция

IDLE-V2 проектируется как постоянный общий игровой мир с двумя режимами взаимодействия — Idle и Active Online RPG. Это не продолжение архитектуры старого локального idle-приложения. Старые репозитории являются read-only источниками идей, контента и отдельных алгоритмов; они не определяют архитектуру нового проекта.

Базовая модель: **Platform Primitives → Game Core → Domain Blocks → Registered Capabilities → Declarative Content/Composition → Application Surfaces**, с отдельными инфраструктурными адаптерами. Подробный контракт ядра, расширения функциональности и взаимодействия игрока описан ниже в разделе “Adaptive Game Core and capability-extension architecture”.

Начинаем с модульного монолита и строгих границ владения. Domain logic не зависит от UI, CMS, ORM, транспорта или конкретного поставщика инфраструктуры. Не создаём микросервис на каждый блок и не создаём пакет на каждую сущность.

## Целевой стек-кандидат

| Область | Кандидат / направление | Статус и условие |
|---|---|---|
| Язык и типизация | TypeScript strict | Целевое направление; контракты проверяются compile-time и runtime |
| Игровой клиент | Godot 4.x | Целевой кандидат для полноценного игрового клиента; runtime/visual QA обязателен на локальном ПК |
| Административная платформа | Payload CMS 4 | Целевое направление; beta только изолированный POC, production после stable/security gates |
| Игровой backend | Nakama 3.x + TypeScript server runtime | APPROVED FOR ISOLATED GREENFIELD PROOF ONLY; проверить как возможную платформенную основу вместо самостоятельной реализации backend primitives |
| Workspace | pnpm workspaces | Кандидат для модульного монорепозитория |
| Persistent storage | Nakama Storage Engine backed by PostgreSQL | Local proof shares the PostgreSQL server process with Payload but uses a separate database and role. Production TLS, backups, restore and HA remain separate gates. |
| Пространственные данные | PostGIS | Кандидат после пространственного proof-of-concept |
| Game DB access | Direct parameterized SQL via `pg` for the T3.2 authoritative transaction proof; Drizzle remains a candidate for bounded data-access needs | `pg` adapter proof verified; ORM adoption and migration runner remain separate decisions |
| Аутентификация | Nakama account/session for the isolated proof | Не дублировать Better Auth в тестовом пути; внешние identity providers/account linking оценивать отдельно после proof |
| Runtime validation | Zod 4.6.7 | Pinned for strict HTTP request validation; content compiler schemas remain separately owned |
| UI state | Zustand или эквивалент | Только presentation state; не источник игровых правил |
| Server/cache state | TanStack Query или эквивалент | Только серверные проекции/кэш |
| UI primitives | Tailwind CSS + Radix UI | Кандидаты; игровой UI kit остаётся нашим |
| Tests | Vitest + Playwright + property/invariant tests | Целевые категории, конкретный набор по proof |
| CI | GitHub Actions | Кандидат для обязательных PR gates |
| Local/dev environment | Docker Compose + GitHub Codespaces | Кандидат для воспроизводимой разработки |
| Realtime transport | WebSocket или подходящий transport adapter | Выбрать по сессионным и масштабным требованиям |
| Media storage | S3-compatible storage + CDN adapter | Потребность ожидается; provider не выбран |
| Observability | OpenTelemetry-compatible instrumentation | Кандидат; подключать вместе с первым серверным proof |

## Решение по игровому backend — Nakama (greenfield proof, 2026-12-22)

**Статус: SELECTED FOR FULL ISOLATED STACK PROOF; NOT YET VERIFIED AS THE FINAL PRODUCTION FOUNDATION.**

Предыдущий выбор Colyseus относился к узкому realtime proof, который исходил из уже существующего Fastify/PostgreSQL ядра. Владелец попросил провести независимую greenfield-проверку Nakama против Colyseus, не отдавая приоритет начатому ядру. Для этой задачи выбран **Nakama**: он представляет более полный game-backend, а не только realtime rooms. Colyseus не входит в текущую сборку.

### Цель эксперимента

Доказать на работающем сценарии, что один стек может поддерживать разработку игры без написания отдельного backend core с нуля: аккаунт/сессия, персонаж, авторитетные игровые команды, состояние мира, инвентарь, задания, crafting, combat, постоянное сохранение, realtime/presence там, где это нужно, и публикация контента из CMS.

### Целевая архитектура трёх систем

| Система | Ответственность | Не должна делать |
|---|---|---|
| Godot 4.x | Сцены, визуальный мир, камера, анимация, input, UI, локальное состояние отображения, transport adapter к Nakama | Самостоятельно выдавать награды, менять инвентарь/HP/XP, определять владение персонажем или считать доверенные результаты боя |
| Nakama | Account/session, серверные RPC и realtime, игровые домены/use cases, валидация, авторитетные правила, idempotency, постоянное состояние, проекции для клиента | Зависеть от доступности CMS в каждом gameplay request; исполнять произвольный код/формулы, переданные CMS |
| CMS (Payload 4 beta; Strapi 5 comparator) | Авторинг и публикация валидированного контента, версии, локализация, связи, описание предметов/локаций/ресурсов/рецептов/заданий/врагов | Владеть игроками, инвентарём, сессиями, боевым состоянием или наградами |
| PostgreSQL 17.12 | Nakama and Payload persistence in separate databases/roles | Shared schemas or direct cross-service table access; Nakama Storage Engine remains the only game-state API |
| PostgreSQL CMS DB | Изолированное хранилище CMS и её авторских документов | Хранить gameplay save или заменять Nakama persistence |

### Почему Nakama выбран для greenfield proof

1. Nakama включает account/session, storage, RPC, realtime sockets, authoritative multiplayer, matchmaking и social/game services. Это ближе к вопросу владельца: можно ли взять готовый game backend как основу игры, а не добавлять realtime к самописному серверу.
2. Серверный TypeScript runtime позволяет реализовать собственные игровые домены и команды в самом Nakama. Официальная документация рекомендует embedded runtime для серверной авторитетной логики; модифицировать Nakama source не требуется.
3. Godot остаётся полноценным клиентским движком, а не частью серверной бизнес-логики.
4. CMS отделяется от игрового runtime через immutable content bundles. После публикации gameplay продолжает работать, даже если CMS остановлена.
5. Наличие собственного account/session и storage — не недостаток само по себе в greenfield варианте; это преимущество, которое и проверяется. Нужно оценить export/identity portability и цену возможного выхода.

### Обязательное решение по базе данных

Heroic Labs install pages still contain CockroachDB-centric wording and label PostgreSQL as development-only, but an official Heroic Labs staff response (2025-01-22) explicitly confirms PostgreSQL is officially supported; current Heroic Cloud production architecture also uses PostgreSQL. The proof therefore uses **PostgreSQL 17.12** with a dedicated Nakama database and role, alongside a separate Payload database and role. The exact Nakama 3.43.0/PostgreSQL 17 compatibility must pass migrations, storage, concurrency, restart and backup/restore tests before any production decision.

CMS использует отдельную PostgreSQL БД через официальный Payload Postgres adapter. Между CMS DB и Nakama DB нет общих таблиц и прямого SQL доступа.

### Контентный контракт и публикация

- Общий версионированный content schema — единственный контракт для Payload, Strapi comparator, Nakama runtime и Godot.
- В первой версии schema включает Location, Connection, ResourceNode, Item, Recipe, Quest, Enemy, LocaleText, AssetReference и балансные параметры в ограниченных числовых диапазонах.
- CMS сохраняет draft content; publish pipeline выполняет schema validation, relationship validation, referential integrity, stable sorting, canonical JSON и SHA-256 content hash.
- CMS вызывает защищённый server-to-server Nakama RPC через отдельный runtime HTTP key. Этот ключ никогда не попадает в Godot, браузер или public API.
- Nakama проверяет структуру/лимиты/версию, сохраняет bundle под immutable hash/version и атомарно переключает active-content pointer. Старые bundles не перезаписываются.
- Godot получает content projection через Nakama; он не обращается к CMS напрямую во время gameplay.
- Rollback переключает active pointer на ранее опубликованный bundle. Сохранения игрока и их schema version не переписываются.
- CMS unavailable после успешной публикации не мешает игре. Новая версия контента вступает в силу только после успешной проверки и установки в Nakama.

### Как добавляется новая механика

Каждая механика оформляется как feature module с одинаковой структурой:
1. Content contract — какие данные она читает из bundle и какие поля может редактировать автор контента.
2. Domain rules — чистые серверные функции, без UI, HTTP и прямого обращения к CMS.
3. State ownership — какой Nakama storage aggregate/collection принадлежит домену и какие инварианты он защищает.
4. Application command — типизированный command envelope, серверная identity resolution, validation, idempotency и результат.
5. Client presentation — Godot screen/scene/view model и transport call; клиент не дублирует авторитетные формулы.
6. Tests — domain/unit, runtime integration, persistence/concurrency/negative cases и Godot client flow.
7. Registry — явная регистрация feature commands и content validators; новая система не требует правок в несвязанных доменах.

В proof реализуются: exploration/travel, gathering нескольких типов ресурсов, inventory/stack limits, crafting recipe, quest objectives/rewards, turn-based PvE combat, consumable healing и progression/XP. Это тестовые данные, не утверждённый канон Этелии.

### Ограничения Nakama TypeScript runtime

- Runtime исполняется в Goja и должен компилироваться в ES5; Node.js APIs, filesystem, browser APIs и native modules внутри server runtime недоступны.
- Нельзя использовать process-global variables как хранилище игрового состояния; все durable state reads/writes идут через Nakama Storage Engine/официальные server APIs.
- CMS-side Node tooling может использовать crypto/fs для schema validation и canonical SHA-256, но такой код не переносится внутрь Nakama runtime.
- Runtime RPC registration следует официальному global-scope InitModule contract.
- Все критичные записи используют conditional storage versions/StorageWriteRetry; несколько связанных storage writes проверяются на атомарность и конфликтное поведение интеграционными тестами.
- Server-to-server publish RPC требует отсутствия userId в context и валидного отдельного runtime HTTP key. Обычные игровые RPC требуют authenticated user session.

### Что не принимается заранее

- Nakama выбран для proof, но не объявляется production-ready без acceptance gate.
- PostgreSQL не используется как Nakama production datastore; нельзя называть его поддерживаемым только потому, что локальный development режим может запускаться.
- Godot SDK должен пройти импорт, login/RPC, reconnect, desktop export и touch/input QA. При проблеме используем тонкий transport adapter поверх официального HTTP/WebSocket API, не меняя игровые контракты.
- Realtime match/room применяется только к конкретной механике, которая действительно требует live shared session; обычные idle/read/command операции остаются RPC/HTTP.
- Payload 4 beta и Strapi 5 Community проходят одинаковые content model, fixture, publish/export contract и acceptance matrix. Payload не считается победителем до сравнения.
- Текущая экспериментальная ветка не заменяет существующий verified IDLE-V2 core автоматически. После proof сравниваем функциональность, developer ergonomics, persistence, operational burden, security, portability и стоимость выхода.

### Acceptance gate

- Reproducible clean startup/reset, точные версии, lockfiles и секреты вне Git.
- CMS authoring → validation → immutable publish → Nakama storage → Godot content projection.
- Gameplay полностью работает при остановленной CMS после публикации.
- Login → create character → travel → gather → craft → quest progress/claim → combat → consume item → logout/relogin → server restart.
- Все ценные команды серверно авторитетны; client-forged reward/HP/XP/owner IDs отклоняются.
- Idempotent retries и concurrent commands не дублируют ресурсы/награды.
- Content rollback переключает только content pointer и не повреждает player save.
- CI выполняет compile, container startup/health, RPC integration и negative tests на конкретном commit.
- Отдельный local Godot run подтверждает реальную визуальную/управляющую часть; CI headless import не выдаётся за visual QA.
- Production readiness оценивается отдельно: secure PostgreSQL HA, auth hardening, observability, backup/restore, rate limits, migrations, load/security tests и deployment operations.

**Итоговое правило:** мы проверяем Nakama как возможный готовый фундамент игры с нуля. Если proof проходит, дальнейшую игру строим расширением feature modules и content contracts, а не переписыванием backend core. Если не проходит — фиксируем конкретные ограничения и сохраняем независимость от эксперимента.

## Async persistence boundary and PostgreSQL repository — T3.2

The `WorldRepository` port is explicitly asynchronous: reads, commits and idempotency receipt lookups return Promises. Application interaction discovery/execution and registered capability execution await these operations. Network/database I/O must never be hidden behind synchronous domain interfaces.

### Dependency decision

- `pg@8.23.1` is the selected direct PostgreSQL driver for this proof slice; `@types/pg@8.23.1` supplies TypeScript declarations. Both are pinned exactly in `package.json` and `pnpm-lock.yaml`.
- The packages are MIT-licensed; node-postgres supports the current Node runtime. References: https://www.npmjs.com/package/pg and https://www.npmjs.com/package/@types/pg.
- Direct parameterized SQL is intentional for this first authoritative transaction proof. We are not adding an ORM until a concrete need exists and it can preserve explicit transaction boundaries. This is not a rejection of Drizzle for other bounded data-access use cases.
- PostgreSQL 19 is the target database major. The initial baseline passed on PostgreSQL 17; the upgraded PostgreSQL 19.0 CI proof has also passed.
- `fast-check@4.11.0` is pinned as a dev-only property-testing dependency (MIT). Its Node/TypeScript compatibility covers the current Node 22 / TypeScript 5.9 toolchain; it is used only by test code, never by runtime packages. Reference: https://www.npmjs.com/package/fast-check.

### Adapter contract

- `PostgresWorldRepository` implements the async `WorldRepository` port.
- Every multi-statement write transaction checks out one `PoolClient`, sends every statement through that same client, and releases it in `finally`. Pool-level queries are not used inside a transaction.
- A gather transaction checks for a prior receipt, conditionally updates one resource node by expected version and remaining quantity, increments the player's inventory aggregate version, upserts the item quantity, inserts the idempotency receipt, then commits.
- The receipt insert uses `ON CONFLICT (idempotency_key) DO NOTHING`. If a concurrent request used the same key after both requests passed the initial lookup, the losing transaction rolls back all its resource/inventory mutations and returns the duplicate outcome. The application then verifies receipt identity and rejects a key reused for a different command.
- Node, inventory and item counters have nonnegative/safe-integer database constraints. Values read from PostgreSQL are checked before conversion to JavaScript numbers.
- World snapshots are read sequentially on one client inside `REPEATABLE READ READ ONLY`, so nodes, inventories and items come from one consistent snapshot. Do not issue concurrent `client.query()` calls on the same client.
- Gameplay hot paths use bounded projections: `readResourceNode(targetId)` fetches one node; `readGatherState(targetId, playerId)` fetches that node plus one player's inventory/items inside one `REPEATABLE READ READ ONLY` transaction. Interaction discovery and execution use these methods, not the full snapshot. `read()` is reserved for diagnostics/admin proofs and must not be used per gameplay action.
- The in-memory adapter remains useful for fast deterministic domain tests; it is not a substitute for PostgreSQL concurrency/durability evidence.

### Verification and limits

**T3.2 async port — VERIFIED.** Strict typecheck, build and 11 domain/application tests passed on code commit `7e36d29cdef241606bcba0d2ed9ba903b538b779` (run [50860378359](https://github.com/PandaGarry/IDLE-V2/actions/runs/50860378359)).

**T3.2 PostgreSQL adapter proof — VERIFIED on PostgreSQL 19.0 (bounded proof scope).** Repository implementation commit `762c44632680895cebe063eb403ecd90b63193c0`; PostgreSQL 19 CI verification commit `a860bbd68f1853c5b961158d9efc183c6fcad550`; GitHub Actions run [50862142842](https://github.com/PandaGarry/IDLE-V2/actions/runs/50862142842). PostgreSQL 19.0 CI passed strict typecheck, build and 20 Node test assertions/cases (11 domain/application tests plus 8 PostgreSQL integration subtests and the suite container). An earlier baseline also passed on PostgreSQL 17. Verified cases include independent-node concurrency, shared-inventory concurrent increments, idempotency-key collision across different commands, last-resource contention, duplicate concurrent requests, forced mid-transaction rollback, repository/pool recreation with durable receipt replay, and retry after simulated lost response following commit. The final PostgreSQL 19 run had no node-postgres concurrent-query deprecation warning.

**T3.3 process, connection and migration recovery proof — VERIFIED (bounded proof scope).** Code/test commit `98771edb512f37804080207a20bc8d14de42d850`; PostgreSQL 19.0 GitHub Actions run [50863158123](https://github.com/PandaGarry/IDLE-V2/actions/runs/50863158123). Strict typecheck, build and 27 tests passed. A child process commits a gather and exits; a fresh process retries and receives the durable receipt without a second grant. Another child exits with an open transaction; PostgreSQL rolls it back. A forced backend termination during a transaction also rolls back the resource update, and the Pool establishes a healthy connection for a follow-up query and gather.

**T3.3 managed PostgreSQL runtime lifecycle — VERIFIED (bounded composition proof).** Implementation commit `e4368aa58e3a775dadd4be31d5d077018bf3f505`, test commit `63e96c05ec2324e406cbb9f82c575cfbcf50c07f`; PostgreSQL 19.0 GitHub Actions run [50863646533](https://github.com/PandaGarry/IDLE-V2/actions/runs/50863646533). Strict typecheck, build and 29 tests passed. `startPostgresGameRuntime` validates options, owns the Pool, verifies connectivity, applies ordered migrations before exposing the application, injects `PostgresWorldRepository`, exposes a database health check and returns an idempotent close promise. Startup migration failure closes the Pool. This is a runtime composition primitive, not yet an HTTP/realtime server or production deployment.

**T3.4 generated invariant proof — VERIFIED.** Code/test commit `9f35305c99585c0c005c79cac5ba4e55be52bc8b`; PostgreSQL 19 GitHub Actions run [50864146289](https://github.com/PandaGarry/IDLE-V2/actions/runs/50864146289). A deterministic `fast-check` property suite runs 100 generated sequences (up to 100 commands each) and checks resource conservation, valid/nonnegative state, node version increments, player inventory version/item totals, idempotent replay and rejection of mismatched idempotency-key reuse.

**T3.4 bounded read models — VERIFIED.** Initial bounded-read commit `7f5491b357c643255da12738ef351434eca780ed`; retired-target replay regression commit `efca8de98603095672c3fbc70e724367ee567cd7`; PostgreSQL 19 GitHub Actions run [50866071913](https://github.com/PandaGarry/IDLE-V2/actions/runs/50866071913). Strict typecheck, build and 33 tests passed. Tests prove gameplay interaction paths do not request a full-world snapshot, targeted node/player-inventory projections use a consistent database snapshot, and a durable idempotency receipt still replays after its world target is retired. Test files sharing the CI database are run serially.

**T3.4 diagnostic benchmark — EXECUTED SIX TIMES (informational only).** The isolated `pnpm bench:world` harness ran on PostgreSQL 19.0 / Node v22.24.0 / Ubuntu GitHub Actions:
- [50865995293](https://github.com/PandaGarry/IDLE-V2/actions/runs/50865995293), initial baseline.
- [50866527750](https://github.com/PandaGarry/IDLE-V2/actions/runs/50866527750), refined fixture cleanup/resource-kind handling.
- [50867113338](https://github.com/PandaGarry/IDLE-V2/actions/runs/50867113338), first contention workloads.
- [50867426218](https://github.com/PandaGarry/IDLE-V2/actions/runs/50867426218), retry counters.
- [50867854028](https://github.com/PandaGarry/IDLE-V2/actions/runs/50867854028), exact-prefix cleanup and repeat contention workload.
- [50867961053](https://github.com/PandaGarry/IDLE-V2/actions/runs/50867961053), same-run comparison of immediate retry and bounded exponential backoff; code commit `3d3bcc2c6d04e1eea87dba729f72748493e33358`.

Each run used 5,000 resource nodes, 500 inventories, 10,000 inventory items, pool max 12, 10 full snapshots, 250 targeted samples per read path and 800 write operations across 8 workers.

| Operation | p50 | p95 | p99 | Throughput |
|---|---:|---:|---:|---:|
| Full-world diagnostic snapshot (six-run range) | 71–147 ms | 79–164 ms | 79–164 ms | 6.7–13.8/s |
| Targeted resource-node read (six-run range) | 0.129–0.335 ms | 0.211–0.395 ms | 0.269–0.452 ms | 2,917–6,766/s |
| Node + player-inventory projection (six-run range) | 0.476–1.097 ms | 0.719–1.255 ms | 0.934–2.650 ms | 885–1,770/s |
| Independent-node gather transaction (six-run range) | 4.696–9.913 ms | 9.598–34.729 ms | 12.993–171.585 ms | 464–1,465/s |
| Eight workers on one resource node, immediate retry (three runs) | 19.3–37.8 ms | 84–162 ms | 141–254 ms | 140.8–265.5/s |
| Eight workers sharing one inventory aggregate (three runs) | 4.9–10.9 ms | 17.9–30.8 ms | 26.4–42.4 ms | 559–1,149/s |
| Eight workers on one node with 2–20 ms exponential backoff (one run) | 11.794 ms | 146.021 ms | 261.849 ms | 225.9/s |

The latest run compared retry strategies on the same dataset. Immediate retry completed 800 same-node gathers in 5,967 attempts (5,167 retries; 7.46 attempts/success; max 46) at 140.8 successful operations/s. Exponential backoff (2–20 ms plus 0–2 ms worker jitter) completed the same 800 operations in 2,329 attempts (1,529 retries; 2.91 attempts/success; max 33) at 225.9/s. Median latency improved from 37.8 ms to 11.8 ms and throughput by about 60%; p95 improved modestly (162 ms to 146 ms), while p99 was slightly worse (254 ms to 262 ms) and one outlier reached 760 ms. This is one shared-runner experiment, not a production retry policy; it supports bounded backoff as a candidate but does not settle tail-latency tuning.

Shared-CI variability is substantial: runner hardware and concurrent load are uncontrolled, so ranges are diagnostic observations, not confidence intervals, production capacity, SLOs or acceptance thresholds. Mixed workloads, network distance, sustained load and production hardware remain unmeasured. The benchmark harness refuses non-empty game-state tables and non-benchmark database names, never truncates existing data, uses unique fixture prefixes, deletes only its own rows and verifies cleanup.

**T3.4 safe-counter invariants — VERIFIED.** Code/test commit `3f1dbc29dd633017d1476fcf8433580fc56ac606`; PostgreSQL 19 CI run [50867525733](https://github.com/PandaGarry/IDLE-V2/actions/runs/50867525733). Strict typecheck, build and 37 tests passed. Runtime input validation uses safe-integer checks; node versions, inventory aggregate versions and item quantities reject increments beyond `Number.MAX_SAFE_INTEGER`. In-memory tests prove each exhaustion path leaves state unchanged. PostgreSQL tests prove that an exhausted inventory version or item quantity rolls back the preceding resource decrement and does not persist an idempotency receipt. The PostgreSQL adapter uses conditional upserts with `RETURNING` and explicit exhaustion errors rather than relying on a later database check-constraint exception.

Representative production-like load/performance validation remains NOT STARTED.

### Transactional migration runner

`packages/world-domain/src/migrations.ts` exposes `applyMigrations(pool, orderedMigrations)`. It validates unique stable migration IDs, acquires a session-level PostgreSQL advisory lock on one checked-out client, creates a checksum ledger, rejects changed SQL for an already-applied ID, and runs each migration SQL plus its ledger insert in one transaction on that same client. The lock is released in `finally`; a broken client is destroyed rather than returned to the pool.

PostgreSQL 19 tests prove concurrent runners apply one migration exactly once, checksum drift is rejected, and failed migration SQL rolls back both schema changes and ledger advancement. The SQL migration remains supplied by the caller; production packaging must supply the ordered migration list and deployment must coordinate schema compatibility across rolling application versions.

This does **not** yet prove host/kernel crash recovery, physical storage failure, network partition or ambiguous socket-level commit acknowledgement, production failover, multi-host deployment, authenticated API integration, backwards-compatible rolling schema deployment, a down-migration/restore strategy, or representative load/performance. The runtime factory now owns Pool startup/health/shutdown for the proof composition, but it is not connected to an HTTP/realtime server or deployment orchestration. The full-world `read()` snapshot is proof/debug oriented; large-world production paths need bounded aggregate reads/read models before rollout.

## T3.5 authenticated HTTP command boundary

**Status: IMPLEMENTING; transport proof only, not production deployment.**

Pinned dependencies:
- `fastify@5.12.10` (MIT), Node 22-compatible, selected as the HTTP server for the first API proof. The stable Fastify 5 line is used; do not move to an alpha/next major without a separate compatibility review. References: https://github.com/fastify/fastify/releases/tag/v5.12.10 and https://fastify.dev/docs/latest/Reference/LTS/.
- `zod@4.6.7` (MIT), selected for strict runtime request validation. Current TypeScript 5.9.3 meets Zod 4's TypeScript 5.5+ baseline. References: https://zod.dev/v4 and https://www.npmjs.com/package/zod.

`createGameHttpServer` requires both the game application and an injected authenticator; there is no anonymous/default bypass. The authenticator receives the Authorization header and returns a canonical player ID or no actor. The API normalizes and bounds that ID before it becomes the authoritative actor context.

Initial routes:
- `GET /v1/world/targets/:targetId/interactions` — authenticated interaction discovery.
- `POST /v1/interactions/:interactionId/execute` — authenticated authoritative command execution.

Security/contract rules:
- Zod schemas are strict and bounded; unexpected body keys are rejected.
- The client cannot submit `playerId`, `actorId` or `capabilityId`; identity comes only from the authenticator, and capability is resolved from published content.
- Expected versions must be positive safe integers; idempotency keys and IDs have explicit length bounds.
- Authentication runs in Fastify's `onRequest` hook before payload parsing; an unauthenticated oversized body is rejected before the parser handles it.
- Request body limit is 16 KiB; unsupported media types are rejected.
- Domain errors map to stable HTTP status/error codes; parser errors and not-found responses use sanitized envelopes; unexpected errors return `INTERNAL_ERROR` without leaking details.
- Tests use Fastify `inject()`; no public network listener is required for the proof.
- **Transport proof VERIFIED:** code/test commit `99a900b63586bedff798a837f4070078a219feee`; PostgreSQL 19 CI run [50869713521](https://github.com/PandaGarry/IDLE-V2/actions/runs/50869713521); strict typecheck, build and 46 tests passed, 0 failed, 0 skipped. Tests cover auth-before-parsing, normalized/bounded actor IDs, spoofed actor/capability fields, unsafe versions, stale conflicts, idempotency reuse, malformed JSON, request size/media type limits, unknown routes and sanitized internal failures.

Not implemented/approved yet: real identity provider/session lifecycle, Better Auth integration, API/runtime production bootstrap, CORS and trusted-origin policy, rate limiting, cookie/CSRF policy, API versioning/deprecation policy, deployment readiness and production load. Do not treat the test authenticator as a production auth implementation.

## Что не выбираем заранее

- Не утверждаем Redis, Kafka, BullMQ, Kubernetes, микросервисы или распределённую симуляцию до измеренной необходимости.
- Не утверждаем 2D/2.5D/3D renderer до проверки UX и spatial proof.
- Не делаем Supabase или другой BaaS источником истины по игровым транзакциям без отдельного доказательства соответствия.
- Не принимаем сторонний rules engine/state-machine framework до сравнения с небольшим собственным typed registry и constrained composition.
- Не переносим старые stores, save contracts или клиентскую архитектуру автоматически.
- Не связываем domain packages напрямую с React, Zustand, CMS SDK, ORM, браузерными API или сетью.

## Принцип выбора готовых модулей и плагинов

Готовые решения приветствуются, если они сокращают разработку без захвата архитектурного контроля. Каждый кандидат оценивается по: соответствию use case, зрелости и поддержке, лицензии, security history, совместимости, расширяемости, performance, миграционным возможностям, наблюдаемости и стоимости выхода/замены.

Сторонние компоненты подключаются через адаптеры или ограниченные integration modules. Внутренние доменные контракты не должны зависеть от специфических типов поставщика. Сначала proof на одном реальном сценарии, затем принятие зависимости. Не добавлять библиотеку “на будущее” без конкретного потребителя.

## Почему не переносим IDLE-RPG-V2 целиком

Это более ранняя Melvor-подобная реализация с большим числом навыков и старыми store/save контрактами. Она полезна как reference, но перенос старых stores и типов закрепит прежние архитектурные ограничения.

## Почему Aethelia — основной источник

IDLE-Test содержит более поздние решения: 4 столпа / 12 ветвей, единая профессия «Сбор», предметный каталог, экипировку, тему, сохранения и миграции. Открытый PR #21 добавляет UI и Combat 2.0 MVP, отсутствующие в main на зафиксированном SHA. Но PR открыт и не смёржен; его код не считается автоматически принятым или независимо проверенным.

## Целевая структура

    apps/web/                 React UI, routing, presentation
    packages/game-domain/     progression, combat, items, gathering
    packages/game-content/    версионированные каталоги и balance
    packages/game-runtime/    clock, ticks, offline simulation, workers
    packages/save-system/     schema, migrations, import/export
    packages/persistence/     IndexedDB и будущий cloud adapter
    packages/ui-kit/          theme tokens и UI primitives
    packages/test-fixtures/   общие fixtures
    docs/                     audit, architecture, decisions, gameplay, QA

Домен не импортирует React, Zustand, IndexedDB, Supabase или браузерные API. Время и RNG передаются явно.

## Принципы

1. Один авторитетный игровой state; UI не реализует игровые формулы.
2. Детерминированные симуляции: явные time, RNG и configuration.
3. Fixed-step simulation с ограниченным catch-up; не зависеть от частоты кадров.
4. Offline progress — отдельная функция snapshot + elapsed time -> snapshot + report.
5. Web Worker вводить после профилирования длинных симуляций.
6. Versioned save schema, runtime validation, миграции и резервный путь восстановления.
7. Контент и баланс отделены от логики и проходят валидаторы.
8. Измерять initial bundle, long tasks, memory и offline simulation time.
9. Локальная игра продолжает работать без сети.
10. Backend/auth/cloud подключать через адаптеры, когда контракты будут утверждены.

## Открытые решения

- Нужны ли аккаунты и облачная синхронизация в первом релизе.
- Как offline simulation взаимодействует с combat encounters.
- Нужен ли PixiJS или DOM/CSS достаточно.
- Сколько контента и ассетов попадёт в первый runtime build.
- Какая совместимость требуется со старыми сейвами.

## Условие окончательного утверждения

Полный аудит, domain/runtime/save прототип, воспроизводимая сборка в Codespaces, тесты offline progression и save round-trip, измерения на мобильном устройстве. До этого стек — выбранное направление, а не объявленная готовой реализация.


## 8. UI и инженерные инструменты

Дополнительно к базовому стеку:
- Tailwind CSS 4 + CSS variables/design tokens — быстрые адаптивные layout и единая тема.
- Radix UI primitives — доступные dialogs, popovers, tabs, menus и keyboard interactions; игровые компоненты оформляются своим UI kit.
- Lucide icons — только для системных действий; игровые иконки идут через утверждённый art pipeline.
- React Query/TanStack Query — только для server/cache state, не для локального игрового state.
- PWA/service worker — оценить после local persistence и offline runtime; не вводить до согласования cache/update policy.

Не выбирать Next.js на старте: приложение — client-first idle RPG с локальным игровым циклом и offline save. SSR не даёт достаточной ценности для игрового runtime, зато добавляет server/client boundary и hosting complexity. Если появится отдельный SEO-лендинг, его можно разместить отдельно от игрового приложения.

## 9. Стратегия тестов

- Pure domain: тесты без браузера и React. Сохранить возможность запуска без UI; можно оставить Node built-in test runner для полностью чистых модулей.
- App/integration: Vitest для Vite-native окружения, adapters, React components и storage mocks.
- E2E: Playwright для flows создания героя, прогрессии, боя, экипировки, импорта/экспорта сейва и responsive.
- Simulation: seeded RNG + фиксированное время; golden fixtures для offline simulation и balance scenarios.
- Visual regression: Playwright screenshots для ключевых viewport после стабилизации UI.

## 10. Supply-chain и воспроизводимость

- pnpm lockfile обязателен; CI использует frozen lockfile.
- Рассмотреть minimumReleaseAge (например 24 часа) как защиту от свежих вредоносных релизов, с узким allowlist только для обоснованных исключений.
- Не использовать floating dependencies без необходимости.
- Секреты и service-role credentials не попадают в client bundle.
- GitHub Actions выполняет install, lint, typecheck, unit, build и выбранные E2E smoke.

## CMS integration decision
The target CMS major is Payload 4.x with PostgreSQL, as recorded in docs/architecture/CMS_DECISION.md. Start with an isolated beta POC; public production authoring/publishing requires stable Payload 4 and successful CMS-01..18/security gates. Payload 3 and Strapi 5 are fallback candidates only if defined hard gates fail. The game runtime consumes immutable, validated, versioned bundles and never depends on CMS availability.


## Gameplay architecture boundaries — 2026-12-21

The Game Design Bible defines one character and one world shared by Idle and active Online RPG play. This creates the following technical boundaries:

- **Game domain:** pure rules for character progression, inventory, gathering, crafting, combat resolution, rewards and world-state transitions. It must not depend on React, Zustand, browser APIs, CMS SDKs or database clients.
- **Activity planner:** stores player-authorized idle assignments, their inputs, location, limits and completion policy. It does not make narrative choices or autonomously enter unknown/high-risk content.
- **Simulation runtime:** evaluates elapsed time against an explicit snapshot, content version, clock and deterministic RNG. It returns a new snapshot plus an auditable report; it must be bounded and idempotent at the persistence boundary.
- **Active session orchestration:** coordinates exploration, combat, quests and cooperative actions. Important actions are explicit commands validated by authoritative domain/backend rules.
- **World state service:** owns shared mutable regional/settlement state, event history, collective projects and conflict resolution. The CMS is not the world simulation.
- **Content pipeline:** Payload authors definitions and narrative data; a validator/compiler publishes immutable versioned bundles. Runtime consumes bundles without depending on CMS uptime.
- **Persistence:** personal character state and shared world state have distinct ownership and consistency rules. Never treat a local client save as authority for shared economy or multiplayer outcomes.

### Idle/Active fairness requirements

1. Offline progression must not mint unlimited resources or bypass scarce/high-risk sources.
2. Active play must offer meaningful decisions and exclusive categories of experience, not merely a faster timer.
3. Idle assignments are prepared and bounded; they cannot complete quests, boss encounters, unknown exploration or group content.
4. Both modes share the same inventory, skills and economic rules; there are no parallel currencies or duplicate progression tracks.
5. Returning after a long absence must use capped catch-up and transparent reporting, not a punitive backlog.
6. Server-authoritative validation is required before any shared-market, world-state or multiplayer mutation.

These are architecture constraints derived from the proposed gameplay design. Exact limits, protocols and persistence schema remain OPEN until their system contracts are designed. No runtime implementation is implied by this section.


## CMS as the full game control plane — design direction 2026-12-21

**Design direction: APPROVED for architecture planning; implementation status: NOT IMPLEMENTED.**

Payload is not merely a lore editor or a database-backed catalogue. It is intended to be the primary administrative control plane for the game: the place from which authorized staff can inspect, create, configure, balance, connect, schedule, publish and operate every game element that has been deliberately exposed as content, configuration, a world definition or an administrative operation.

The target is broad: staff should be able to manage the game down to small authored details — individual objects and environmental props ("every stone"), their placement and variants, descriptions, interactions, conditions, availability, resource properties, NPC routines, spawn rules, encounter composition, loot, recipes, prices, progression tuning, event schedules, regional settings, UI-facing content and other supported game definitions — without editing application source code for routine changes.

This is a stronger goal than a conventional CMS. Payload is the administrative product and control plane; the game runtime remains the authoritative execution environment.

### What must be editable through administration

The system should expose, through typed and validated admin interfaces:

1. **World construction:** continents, regions, subregions, settlements, districts, locations, routes, points of interest, terrain/biomes, environmental objects, props, placement, variants and discoverability.
2. **People and societies:** races/species, cultures, factions, NPC definitions, roles, schedules, relationships, dialogue, services, reputation and local rules.
3. **Gameplay content:** skills, attributes, specializations, activities, encounters, enemies, bosses, quests, objectives, conditions, rewards, dungeons and events.
4. **Items and production:** items, equipment, resources, gathering nodes, durability, qualities, tools, recipes, production chains, stations, inventories/templates and loot tables.
5. **Economy and world tuning:** prices, sinks/sources, market parameters, resource regeneration, scarcity, taxes/fees, trade rules, regional modifiers and controlled balancing parameters.
6. **Mechanic configuration:** supported formula parameters, thresholds, coefficients, caps, cooldowns, costs, durations, probabilities, state-machine transitions, eligibility rules and configurable action/effect definitions.
7. **Presentation and communication:** text, localization, images, icons, audio references, UI labels, tutorial flows, announcements and content visibility.
8. **Operations:** feature flags, event activation, maintenance notices, rollout windows, content versions, environment-specific overrides, emergency disable switches and operational dashboards.
9. **Administration itself:** staff accounts, roles, granular permissions, review/publish rights, audit history and protected high-privilege actions.

This inventory is a target capability map, not a claim that all collections or screens already exist. The exact collection model should be implemented incrementally around reusable schemas and admin patterns, not as one enormous bespoke collection.

### Three levels of change — the critical boundary

The goal is to eliminate routine source-code edits, not to pretend that software can invent arbitrary new executable behavior from database records.

- **Level A — Content/data changes:** create or edit an item, NPC, settlement, prop, dialogue, quest, recipe, spawn group or world object. These should be fully admin-managed.
- **Level B — Configuration and composition of existing mechanics:** tune supported parameters, combine approved conditions/effects, configure state machines and workflows, define schedules, balance formulas within supported expression capabilities, enable/disable features and compose existing behavior. These should be admin-managed and should cover the overwhelming majority of live-game tuning and content operations.
- **Level C — New executable capability:** invent a mechanic the runtime does not know how to perform, add a new primitive action/effect, change a domain invariant, introduce a new persistence model or protocol, or alter core simulation algorithms. This still requires code, review, tests and a software release. The new capability should then become configurable through Payload so future content can use it without another code change.

This distinction is not a retreat from full administration. It is how we make the promise reliable: **build a rich library of reusable mechanic primitives and a declarative rules/composition layer, then expose their safe parameters and combinations to administrators.**

### Declarative mechanics and extension model

The architecture should progressively provide:
- a typed registry of runtime-supported actions, effects, conditions, triggers and selectors;
- versioned, declarative rule definitions referencing only registered primitives;
- constrained formula/expression support for approved numeric and conditional logic;
- state-machine and workflow definitions with explicit transitions and bounded execution;
- schema-aware editors, validation, dependency/reference checks and preview/simulation tools;
- compatibility/version declarations so a content bundle cannot request capabilities unsupported by the deployed runtime;
- a future extension interface for genuinely new primitives, implemented as reviewed code modules rather than arbitrary code pasted into CMS fields.

Do **not** execute arbitrary JavaScript, TypeScript, SQL, shell commands or unrestricted scripts from CMS content inside the authoritative game server. An unrestricted script field is not a safe substitute for an extensible game engine: it bypasses type guarantees, makes behavior difficult to test and reproduce, expands the attack surface and can compromise server availability or player data. If a future sandboxed scripting runtime is justified, it requires a separate security and determinism decision, resource limits, capability restrictions, versioning and test gates.

### Administration hierarchy and governance

Role-based access control is necessary and is part of the product, not an afterthought. The design should support granular permissions by domain, collection, field, operation, environment and publication stage. Initial role concepts (names are provisional):

- **Viewer / Analyst:** read-only access to permitted content, history and dashboards.
- **Content Editor:** create and edit assigned content, but cannot publish protected/global changes.
- **Domain Manager:** manage one or more domains (world, narrative, items, economy, combat, events) and submit/publish within assigned scope.
- **Game Operator:** operate live events, feature flags, schedules and approved operational controls.
- **Senior Administrator:** broad cross-domain control, advanced balancing, emergency controls and high-impact publishing.
- **Owner / Root Administrator:** full administrative authority, role assignment, security policy and protected system-level operations.

Do not rely on role names alone. Enforce permissions server-side, deny by default, separate publish rights from edit rights where appropriate, protect role escalation, and record the actor and before/after values for sensitive changes. High-impact actions should support re-authentication or explicit confirmation, optional second-person approval, staged rollout and rollback. A top-level administrator may have broad authority, but must not be able to bypass immutable safety invariants, database integrity or platform security through ordinary content editing.

### Publishing, versioning and runtime delivery

The operational path is:

`Payload Admin → PostgreSQL → schema/reference validation → content compiler → immutable versioned bundle + manifest → distribution/API/CDN → game client and authoritative backend`

Requirements:
- Draft, review, preview, scheduled publication and rollback.
- Immutable published versions; edits to a draft never mutate a bundle already used by live sessions.
- Atomic publication: a release is either fully valid and activated or not activated.
- Manifest records content version, schema version, required runtime capabilities, build/source revision and integrity hashes.
- Runtime pins or explicitly adopts a content version; active sessions must not silently mix incompatible versions.
- Environment separation (development/staging/production) and promotion of the same reviewed release between environments.
- Validation of all references, IDs, localization keys, numeric ranges, dependency graphs and mechanic capabilities before publication.
- Audit trail with actor, timestamp, reason, affected records, previous/new values and publication/rollback outcome.
- Preview tools and representative simulations for balance-sensitive changes.
- Emergency disable/rollback paths for harmful content or configuration releases.

Payload uptime must not be required for the game to continue running. Published bundles are runtime inputs, not live database queries for every gameplay operation.

### Mutable world state is not authored content

A settlement's authored definition, starting services, NPC templates, resource-node definitions and allowed upgrade paths belong in content management. Its live stock, current danger, completed collective projects, player transactions and evolving shared state belong to authoritative backend/world simulation storage. The admin control plane may inspect and, with explicit high-level permission and audit, perform supported operational interventions — but it must not turn the CMS document into the authoritative transactional store.

### Architectural consequence

We are explicitly choosing **maximum practical administrative control** over all supported game content and mechanic configuration. We are not choosing arbitrary database-driven execution of unreviewed code. The codebase must be designed so new runtime capabilities are reusable, discoverable and configurable in Payload after they are implemented once.

This section supersedes any narrower interpretation of Payload as only a content editor. It does not change the existing Payload 4 beta/stable production gate: beta remains isolated POC-only; production authoring/publishing waits for stable release and acceptance/security gates.


## Modular game blocks and CMS administration model — 2026-12-21

**Design direction: APPROVED for architecture planning.** This section defines the preferred way to structure the game and its administrative surface. It is not an implementation claim.

### 1. The block is the unit of ownership

The game should be organized as a set of cohesive **game blocks** (bounded functional modules). A block owns a recognizable domain capability, its data model, rules/configuration surface, validation, dependencies and operational lifecycle. It exposes stable contracts to other blocks.

Examples of candidate blocks:
- World & Geography
- Settlements & Infrastructure
- Environment & Objects
- Characters & Societies
- NPCs & Dialogue
- Items & Equipment
- Resources & Gathering
- Crafting & Production
- Economy & Trade
- Skills & Progression
- Combat & Encounters
- Quests & Narrative
- Dungeons & Exploration
- Events & World Operations
- Social & Guild Systems
- Presentation & Localization
- Game Rules & Global Settings
- Administration & Publishing

These are domain candidates, not a final mandatory list. During implementation, closely related domains may be combined or split when real cohesion, ownership and workflow justify it. Avoid creating a module for every individual collection or entity.

A game block is not automatically a microservice. Start with a modular monolith/workspace package boundaries and explicit interfaces. Extract services only when scale, isolation, team ownership or operational requirements demonstrate a real need.

### 2. Every block follows one reusable contract

Each block should have a consistent definition, even if its internal complexity differs:

1. **Identity and purpose:** stable block ID, name, owner/domain, description and lifecycle status.
2. **Data model:** entities, fields, IDs, relationships, localization and media references; typed schemas and validation.
3. **Domain contract:** supported commands, queries, state transitions, invariants and emitted events.
4. **Admin experience:** navigation entry, list/detail/editor views, filters, bulk operations where appropriate, relationship pickers, previews and contextual help.
5. **Configuration surface:** every supported parameter, formula input, condition, trigger, effect, schedule, limit and feature switch that should be adjustable without code.
6. **Permissions:** read/create/update/archive/publish/operate actions, field-level restrictions where necessary, environment scope and high-risk capabilities.
7. **Validation and diagnostics:** required fields, ranges, unique constraints, reference integrity, compatibility, warnings and actionable errors.
8. **Publication contract:** what is included in a content bundle, dependency closure, schema/content version, compatibility requirements and activation policy.
9. **Dependencies and events:** declared dependencies on other blocks, consumed contracts and emitted domain events; no hidden cross-module database coupling.
10. **Lifecycle and recovery:** draft/review/published/deprecated states, change history, rollback behavior and data migration policy.
11. **Tests and fixtures:** schema tests, domain tests, integration contract tests, representative fixtures and publication tests.
12. **Observability:** structured diagnostics, validation reports, publication history and runtime health signals relevant to the block.

A block may initially implement only the subset it needs, but its ownership and contracts must be explicit. Shared platform capabilities (auth, audit, media, localization, publishing) should be reused rather than reimplemented per block.

### 3. Separate entities, blocks and capabilities

These concepts must not be conflated:

- **Entity/record:** an individual editable thing, such as a stone prop, sword, NPC, recipe or settlement.
- **Block/module:** the functional domain that owns and manages a family of entities and behavior, such as Environment, Items or Economy.
- **Runtime capability:** executable behavior implemented in the game engine, such as applying a status effect, calculating a trade quote, resolving a gathering action or advancing a production queue.
- **Admin tool:** the interface that allows authorized staff to compose and operate entities/configuration using those capabilities.

A record must not become an isolated code module. A block must not duplicate another block's ownership. An admin tool must not become the source of game rules: it edits validated definitions; the domain/runtime interprets them.

### 4. Proposed logical platform structure

The initial code organization should support clear ownership without prematurely distributing the application:

- `apps/admin`: Payload application, admin navigation and domain-specific admin components.
- `apps/game`: player-facing game client.
- `apps/server`: authoritative API, command handling and world-state orchestration.
- `packages/game-domain`: pure domain rules and shared invariants.
- `packages/game-runtime`: deterministic simulation and execution of registered capabilities.
- `packages/content-contracts`: schemas, IDs, references and content compatibility contracts.
- `packages/content-compiler`: validation, dependency resolution, compilation and manifest generation.
- `packages/content-sdk`: typed runtime access to published content.
- `packages/world-state`: shared mutable world state contracts and services.
- `packages/platform-auth`, `platform-audit`, `platform-media`, `platform-localization`: reusable cross-cutting capabilities.
- `packages/test-fixtures`: canonical fixtures and contract test helpers.

This is a target logical map, not a demand to create all packages immediately. Keep the first implementation small and extract packages when real ownership boundaries appear. Payload's own application and collection structure should follow the same domain boundaries.

### 5. Cross-block references and dependency rules

- Every entity has a stable immutable ID independent of its display name, slug or location.
- Relationships use validated IDs/references, not copied display text or fragile array positions.
- The content compiler resolves the dependency closure for a release and reports missing, cyclic or incompatible references.
- A block declares which other block contracts it consumes. Circular dependencies are rejected or redesigned.
- Shared primitives (IDs, localization, asset references, units, time conventions) belong to shared contracts, not duplicated local definitions.
- Cross-block changes are coordinated as a publication set when partial publication would produce invalid content.
- Deletion of referenced or historically significant entities is normally replaced by archive/deprecation and explicit migration; hard deletion is restricted.
- Content must declare required runtime capability IDs and minimum compatible runtime/content schema versions.

### 6. Admin navigation and user experience

The admin panel should be organized by staff tasks and game domains, not by raw database tables. A domain landing page should show its key entities, health/validation status, recent changes and common actions. Editors should be able to navigate relationships in context — for example, from a settlement to its districts, locations, NPCs, services, resource nodes and local events — without losing their place.

Provide reusable admin patterns:
- searchable indexes with filters, saved views and safe bulk editing;
- structured detail editors with grouped sections and contextual descriptions;
- relationship pickers and reverse-reference views;
- visual/world placement tools when spatial authoring is needed;
- formula/rule builders with typed operands and live validation;
- preview using representative runtime fixtures;
- comparison of draft vs published values;
- validation diagnostics linked directly to offending records;
- change history, reason-for-change and rollback controls.

Do not build every specialized visual editor at the beginning. First establish consistent schemas, navigation, reusable form patterns and the content pipeline; then add dedicated tools where generic forms are inadequate (for example, map/placement editor, dialogue graph, quest flow, production-chain graph or encounter composer).

### 7. Configuration coverage: make "editable in CMS" measurable

For each block, maintain a **configuration coverage matrix**. Every property/rule is classified as:
- **Content:** editable record/definition.
- **Balance:** tunable numeric or categorical parameter.
- **Composition:** configurable combination of registered conditions, actions, effects or transitions.
- **Operation:** activation, schedule, rollout, pause or emergency control.
- **Code-owned invariant:** deliberately not editable because changing it could violate correctness, security, economy integrity or protocol compatibility.

The first four categories should be administered through Payload or its integrated admin tools. Code-owned invariants must be few, documented, justified and protected by tests. A block is not considered administration-ready until its matrix is reviewed and the supported changes are actually reachable in the admin UI.

This matrix prevents two failure modes: hiding important settings in source code, and exposing dangerous internals as arbitrary editable values.

### 8. Change lifecycle and safe publishing

A normal change follows:

`Edit draft → schema validation → cross-reference/dependency validation → preview/simulation → review/approval (when required) → compile → immutable release → staged activation → monitoring → retain rollback target`

Content changes should not silently rewrite live state. The publication system must identify whether a change affects only future actions, active sessions, existing entities, player-owned state or shared world state. Any required state migration must be explicit, versioned, tested and separately authorized.

Support impact previews where possible:
- number and type of affected entities;
- dependent blocks and references;
- changed balance values and percentage deltas;
- runtime capability compatibility;
- active event/session impact;
- migration requirement and rollback feasibility.

For high-risk changes, support staged rollout, time scheduling, second-person approval and automatic rollback thresholds where technically appropriate.

### 9. Block acceptance criteria

A block is ready for production use only when:
- its ownership and interfaces are documented;
- all intended editable fields and supported mechanic settings are available in admin;
- permissions are enforced server-side;
- references and dependencies validate;
- publication produces a reproducible immutable bundle;
- runtime compatibility is checked;
- changes are auditable and rollback/migration behavior is defined;
- representative domain and integration tests pass;
- operational failure modes and diagnostics are understood.

A block may be marked **DESIGNED**, **IMPLEMENTING**, **VERIFIED** or **DEPRECATED**. Never infer VERIFIED from a design document or a successful admin save alone.

### 10. First implementation slice

Do not build all domain blocks at once. The first technical proof should exercise the complete pattern with a small connected slice:

**World & Geography → Settlement → Location → Environment Object**, plus one **NPC** and one **Item/Resource** reference.

The slice must demonstrate:
- creation/editing in Payload;
- stable IDs and cross-block relationships;
- granular permissions and audit history at least at the foundational level;
- validation of references and required fields;
- compilation to a versioned immutable bundle;
- manifest/runtime compatibility check;
- consumption by a minimal runtime viewer;
- publishing a second version and safely selecting/rolling back the active version.

Use neutral fixture content, not a prematurely finalized canon settlement. This validates the platform before the full design of Voroniy Brod.

### 11. Non-goals and safeguards

- Do not create a microservice for each block.
- Do not create a separate code package for each individual entity type by default.
- Do not allow arbitrary unreviewed executable code in CMS fields.
- Do not let CMS documents become the transactional source of truth for player inventory, currency, market settlement or mutable shared-world state.
- Do not require CMS availability during gameplay.
- Do not expose every low-level internal variable merely because it exists; expose deliberate, documented controls with safe ranges and clear consequences.
- Do not make the admin interface a substitute for tests, code review, runtime observability or database migrations.

The desired result is a game whose content and supported behavior can be assembled and operated through cohesive, independently manageable blocks, while the underlying runtime remains typed, testable, deterministic where required and secure.


## Spatial world model, adaptive blocks and map authoring — 2026-12-21

**Design direction: APPROVED for architecture planning; implementation status: NOT IMPLEMENTED.**

The game is designed around one coherent world model shared by Idle and active Online RPG play. The world is spatial, addressable and editable. Coordinates are first-class domain data, not presentation-only offsets. Any entity that occupies, affects, traverses or observes a physical place must be able to declare an appropriate spatial relationship.

### 1. Separate four concepts that must never be conflated

1. **Domain block:** a functional ownership and administration boundary (for example Environment & Objects, NPCs, Resources, Settlements). It groups schemas, rules, permissions, tools and responsibilities. It is not a fixed container of particular objects.
2. **Spatial area / region:** a geographic or logical area of the world, such as a region, forest, settlement, district, location or sub-area. It describes where something is.
3. **Runtime partition / chunk:** an implementation-level unit for loading, simulation, persistence batching or spatial indexing. It may be generated or resized and must not define editorial ownership.
4. **Entity / instance:** one independently identified object or actor, such as a particular tree, berry bush, rock, NPC, monster, building or dropped item.

A tree can be owned by the Environment & Objects domain, placed in a forest area, loaded through a runtime chunk, and exist as one entity instance. Moving it must not change its identity or force a change to its domain block. A block is therefore an adaptive management boundary, not a rigid box with a permanent inventory.

### 2. Spatial hierarchy and coordinate model

The conceptual hierarchy is:

**World → Region → Subregion/Territory → Settlement or Wilderness Area → Location → Placement/Entity**

Not every level must be a separate database table. Use explicit typed relationships where they add meaning; avoid creating empty hierarchy layers just to match the diagram.

The spatial system must support:
- world/map identity and coordinate-system version;
- position (X, Y, and optional elevation Z);
- orientation/rotation and scale where relevant;
- point, line, polygon and volume geometry;
- parent/child transforms for interiors, buildings and nested scenes;
- terrain, biome, navigation, interaction, spawn, resource and protection layers;
- entity footprint, collision/occupancy shape and interaction range;
- routes, boundaries, zones, influence areas and points of interest;
- spatial queries: nearby entities, within area, intersecting, nearest valid placement, path/route lookup;
- map level of detail and editor/runtime rendering metadata.

Coordinates are game-world coordinates, not latitude/longitude. The exact unit, axis orientation, origin, precision and projection must be chosen once in the first map proof slice and recorded as a versioned contract. Do not mix screen pixels with world coordinates. Rendering converts world coordinates to screen coordinates; zoom, pan, viewport size and device pixel ratio must never mutate authoritative placement.

Use a hybrid spatial model:
- continuous world-space coordinates for flexible placement, movement and geometry;
- optional logical grid/snap cells for tile-like construction, resource layouts and convenient editing;
- explicit geometry/footprints for collision and area checks;
- stable parent transforms for interiors or local maps;
- spatial indexes for efficient queries.

Do not force every game system into a tile grid. Conversely, do not assume arbitrary free placement is always appropriate: each entity type declares its placement mode, snapping policy, footprint and constraints.

PostgreSQL is the shared relational source of truth candidate. PostGIS should be evaluated for geometry types, spatial indexes and intersection/containment queries; it is a strong candidate for the world-map layer, not a requirement to store every game value as a geometry. A simpler integer/grid representation may be preferable for a strictly tile-based subsystem. The proof slice must benchmark and validate the chosen approach before it becomes a hard dependency.

### 3. Adaptive blocks and independently managed contents

A domain block owns capabilities and entity types, not a frozen list of placed instances. For example, Environment & Objects can manage trees, bushes, rocks, plants, resource nodes and decorative props. An editor can:
- add an instance from an approved object definition;
- remove, archive or deactivate an instance according to its lifecycle;
- move, rotate, resize or replace an instance;
- change supported per-instance properties;
- duplicate or distribute instances using bounded tools;
- move an instance between areas without changing its stable ID;
- filter and bulk-edit selected instances;
- inspect reverse references and affected gameplay systems;
- preview collision, access, visibility, spawn and resource consequences.

The example “remove one tree and place a berry bush elsewhere” is a normal content-authoring operation, not a code change. The editor selects a berry-bush definition, creates or moves an instance, chooses a valid location and submits the draft. Validation checks bounds, collision/overlap policy, terrain compatibility, ownership/permissions, references, density limits and any domain-specific rules.

Object definitions and placed instances are distinct:
- **Definition/template:** reusable type data (visual asset references, footprint, allowed terrain, interaction capabilities, default properties, resource behavior, spawn eligibility).
- **Instance:** stable entity ID, definition ID, spatial transform, parent area, instance overrides and lifecycle metadata.
- **Runtime state:** mutable simulation data (e.g. current berry yield, depletion, growth stage, damage, cooldown, ownership or active status) owned by the authoritative world-state service.

Do not copy the whole definition into every instance. Instances reference a versioned definition and contain only legitimate overrides/state. A published definition change must declare whether it affects future spawns only, existing instances, or both.

### 4. Domain ownership versus spatial composition

The map editor is a cross-domain workspace, not a new mega-domain that owns every entity. It provides a spatial view over entities owned by their domain blocks. For example:
- Environment & Objects owns tree/bush/rock definitions and instances.
- Resources & Gathering owns harvest rules, yields, regeneration and gathering eligibility; it may reference a placed resource node.
- NPCs & Dialogue owns NPC identity, routines and dialogue; an NPC placement references its NPC definition.
- Creatures/Encounters owns monster definitions, spawn groups and encounter behavior; spawn regions and placements are spatial references.
- Settlements & Infrastructure owns buildings, districts, service locations and settlement boundaries.

Cross-domain links use stable IDs and explicit contracts. The map editor can compose and inspect them, but must not silently become the owner of another block's business rules.

### 5. Database and data ownership model

Use one PostgreSQL cluster initially if that keeps operations simple, but do not use one unstructured universal table. A single database can contain clearly separated schemas/tables and ownership boundaries. Logical ownership is more important than premature physical database separation.

At minimum, distinguish:

- **Authored definitions:** reusable object, NPC, item, resource, terrain, region and rule definitions. Edited in Payload; versioned and validated.
- **Authored placements/layout:** intended static world composition, map geometry, placements, routes, zones and spawn/resource layouts. Edited in map/admin tools; published with content.
- **Mutable world state:** depletion, growth, damage, spawned actors, ownership, dynamic events and other state that changes during simulation. Owned by the authoritative world-state service, not edited as ordinary CMS content.
- **Player-owned state:** character, inventory, equipment, progression and personal assignments. Owned by the game backend/persistence model.
- **Derived/index data:** spatial indexes, compiled bundles, caches and materialized views. Rebuildable from authoritative sources; never treated as the sole source of truth.
- **Protected invariants:** transaction, security, anti-duplication and consistency constraints enforced by code/database constraints, not editable numeric CMS fields.

Values that designers should tune—health, costs, yields, cooldowns, weights, prices, regeneration rates, spawn chances, thresholds, caps and supported formula parameters—belong in typed, versioned database-backed content/configuration. Avoid unexplained magic numbers in source code. But not every computed or security-critical value should be editable: derived values are calculated; invariants are enforced; mutable runtime values are changed only through authorized domain commands.

Use foreign keys and unique constraints where appropriate, typed columns for core fields, JSONB only for bounded extensible attributes with schema validation, and explicit versioning. Do not turn the whole game schema into arbitrary JSON documents. Stable IDs must survive rename, relocation, reordering and localization changes.

For spatial data, keep canonical coordinates/geometry in authoritative records and maintain indexes for queries. Runtime chunks and caches are derived partitions, not editorial ownership. Avoid duplicating the same coordinate in several competing sources of truth.

### 6. Authoring, publication and live-world safety

A map/content edit follows a controlled lifecycle:

**Select area → edit draft → validate geometry/references/rules → preview impact → review if required → compile immutable content release → staged activation → observe → rollback or migrate if necessary**

Validation includes:
- geometry validity and map bounds;
- legal parent/child relationships and transform composition;
- collision/overlap policy and placement constraints;
- terrain/biome compatibility;
- duplicate IDs and unresolved references;
- navigation/path accessibility where relevant;
- spawn density, resource capacity and encounter constraints;
- affected quests, routes, NPC schedules, gathering spots and player-owned references;
- runtime capability and content-version compatibility.

Removing a tree from authored layout is not the same as deleting a live world entity or erasing its history. If players have interacted with it, depleted it, owned it, stored state against it or referenced it in quests, the change must use a defined lifecycle: deactivate, retire, replace, migrate or remove only when safe. Hard deletion is exceptional. High-impact changes need an impact report and, where appropriate, staged rollout, approval and a rollback/migration plan.

The editor must make the scope clear: “change future world layout”, “apply to existing instances”, or “operate on current live state” are different actions and require different permissions.

### 7. Map editor capabilities

The long-term admin experience should provide a layered world/map editor with:
- world/region/location navigation and searchable entity layers;
- pan, zoom, coordinate readout and snapping controls;
- layer visibility/locking and domain filters;
- selection, multi-selection, move/rotate/duplicate/delete-or-retire;
- definition palette and validated placement;
- property inspector driven by the owning block's schema;
- relationship/reverse-reference inspection;
- collision, footprint, terrain and navigation overlays;
- spawn/resource density visualization;
- before/after diff and impact preview;
- undo/redo for editor operations, draft autosave and revision history;
- bulk operations with preview and explicit confirmation;
- accessible non-canvas list/detail alternatives for precise editing.

Do not build a sophisticated visual editor before the underlying spatial contracts exist. First establish data model, coordinate semantics, placement validation and a simple inspect/place/move/remove workflow. Advanced paint tools, procedural placement, path editing and 3D terrain tools can follow when justified.

### 8. First spatial proof slice

Extend the existing first proof slice, without expanding into a full world editor:

1. Define one small test map with a documented coordinate system and bounds.
2. Create one region/area and one location.
3. Create reusable definitions for a tree, berry bush and rock.
4. Place several independently identified instances with coordinates and footprints.
5. Open the area in a minimal map editor/list view; select, move, remove/retire a tree and place a berry bush.
6. Validate bounds, overlap, references and permissions.
7. Publish a new immutable bundle and inspect the resulting diff/manifest.
8. Confirm the runtime can consume the new layout without CMS availability.
9. Demonstrate that a definition change, placement change and mutable resource-state change are distinct operations.
10. Verify that stable IDs and historical references remain valid after relocation/replacement.

This slice proves the architecture. It does not claim that a live persistent MMO world or full map editor already exists.

### 9. Spatial and data-model acceptance criteria

The spatial foundation is acceptable only when:
- coordinate system, units, axes, origins and transforms are explicit and versioned;
- definitions, instances, placements and mutable state are separate;
- entities retain stable IDs across moves and renames;
- domain ownership is independent of spatial location and runtime chunking;
- cross-domain references are validated and inspectable;
- geometry, collision and placement rules are enforceable;
- authored changes publish as immutable, reproducible versions;
- live-state impact is explicit and protected;
- queries are indexed and representative performance is measured;
- editor operations are permissioned, audited and reversible where possible;
- tests cover coordinate transforms, boundaries, overlap, relocation, references and publication.

No implementation or runtime verification is implied by this design section.

## Persistent-world operations, campaigns and population fairness

### World topology principle

Treat the game as one persistent logical world, not as a set of independent, disposable player-selected servers. Shared character identity, progression, social membership, market contracts and canonical regional/world history must not fragment merely because runtime capacity is partitioned.

This is a product and domain constraint, not a claim that one physical server can host unlimited concurrency. Runtime may use multiple processes, regional partitions, workers, queues, caches and temporary location instances. Before selecting a topology, define authoritative ownership, cross-region command/event contracts, consistency requirements, partition boundaries, recovery behavior and what state is globally shared. Do not create permanent silo economies as an easy population-balancing shortcut.

### Asynchronous population and newcomer support

The world must remain viable when players arrive at different times and progress at different rates. Avoid designs in which early players permanently monopolize all meaningful resources, political offices, land or content.

Design requirements:
- onboarding and starter areas remain useful and protected;
- catch-up paths make current cooperative content reachable without granting instant mastery;
- veterans retain meaningful prestige and expertise without an unlimited power gap;
- horizontal progression and social/economic roles remain valuable;
- essential resources and basic services cannot be permanently monopolized;
- seasonal resets, if ever introduced, affect only explicitly scoped activities and do not erase persistent character/world identity by default.

### Progression curve constraints

Progression should slow through increasing complexity, preparation, cooperation and mastery, not through arbitrary exponential waiting. Prefer bounded vertical growth and meaningful horizontal expansion. Numeric curves, caps, offline limits, catch-up coefficients and time-to-milestone targets must be designed and tested separately. Avoid permanent power creep and mandatory daily attendance.

### Regional population and economy controls

Use a hybrid model: comparable baseline opportunity for each state plus bounded, needs-based correction for sustained imbalance. Candidate controls include NPC migration, employment and profession contracts, settlement grants, available plots, restoration projects, infrastructure support and regional safety operations. Popular hubs may face natural land and service capacity constraints, while demand and trade remain positive opportunities.

Do not apply blanket income nerfs, climate penalties or invasion pressure solely because a region is popular or underpopulated. NPC migration must use durable conditions such as work, housing, food, safety and services rather than raw concurrent-player counts.

### World invasion campaigns

Treat large invasions as scheduled, telegraphed world campaigns with preparation, multiple fronts, inter-state aid, bounded damage and recovery. A campaign can begin from underground threats or an external landmass; its canonical origin remains a worldbuilding decision.

The authoritative simulation must distinguish:
- campaign definition and rules authored as versioned content;
- scheduled campaign instance and its mutable state;
- regional defense assets and infrastructure state;
- player contributions and personal rewards;
- NPC garrisons and baseline defense;
- outcome, damage ledger, restoration tasks and cooldown state.

CMS authors campaign definitions and supported parameters; the authoritative world simulation owns live campaign state and resolves outcomes. Do not let a CMS outage stop an active campaign. Use immutable published campaign bundles, deterministic/traceable resolution where appropriate, idempotent commands, audit trails and bounded recovery workflows.

Defense must not depend exclusively on concurrent player attendance. NPC garrisons and existing infrastructure provide baseline capability; player preparation and cooperation improve outcomes. Damage must be capped and recoverable. Protect player-owned assets and prevent a single failed event from permanently disabling a region.

Leadership loss and eligibility cooldowns are domain rules, not arbitrary UI flags. Store office terms, eligibility history and campaign outcomes as auditable records. A cooldown applies only to the specified political office/coalition eligibility, never as a ban from ordinary gameplay.

### Validation before implementation

Before a live invasion or government system ships, test:
- high/low participation and uneven regional populations;
- players offline during campaign phases;
- one region falling and aid arriving from neighbors;
- repeated defeats and recovery affordability;
- protection of player assets and critical services;
- idempotency/retries and duplicate contributions;
- leadership transition and cooldown enforcement;
- late-arriving players entering an ongoing persistent world;
- migration and regional incentives under adversarial exploitation.

These are future acceptance requirements, not implemented or verified capabilities.


## Foundation technology baseline — 2026-12-21

**Status: APPROVED DIRECTION FOR FOUNDATION IMPLEMENTATION; compatibility and runtime acceptance remain pending.**

This section makes the initial foundation choices explicit. It supersedes earlier generic candidates in this document where they conflict. A chosen technology is not a claim that it has been installed, integrated, load-tested or verified.

### 1. Product architecture

Build one TypeScript monorepo and begin with a **modular monolith**:
- `apps/game`: player-facing web client.
- `apps/server`: authoritative game API, command processing, WebSocket gateway and simulation orchestration.
- `apps/admin`: isolated Payload CMS application/control plane.
- `packages/game-domain`: pure domain rules and invariants.
- `packages/game-runtime`: deterministic simulation, clocks, RNG ports and bounded offline evaluation.
- `packages/content-contracts`: typed schemas, stable IDs, references and compatibility rules.
- `packages/content-compiler`: whole-graph validation and deterministic immutable bundle compilation.
- `packages/content-sdk`: typed access to published bundles.
- `packages/world-state`: contracts for mutable shared-world state.
- `packages/platform-* `: shared auth integration, audit, media, localization and observability adapters only when actual reuse exists.
- `packages/test-fixtures`: canonical fixtures and contract-test helpers.

This is a logical target, not a requirement to create every package on day one. Start with the smallest connected proof slice and extract packages along demonstrated ownership boundaries. Do not create a service/package per game block or entity.

### 2. Initial technology baseline

| Concern | Baseline | Status / guardrail |
|---|---|---|
| Runtime | Node.js 26 LTS | Target; verify Payload 4 and all native dependencies on this runtime |
| Language | TypeScript, strict mode | Required across client, server and shared packages |
| Package manager | pnpm 12 workspaces | Pin exact pnpm version in `packageManager`; commit lockfile |
| Client | React 19.3 + Vite 8.x | Client-first; no Next.js requirement |
| Server | Fastify 5.x | Modular HTTP server; keep domain independent of Fastify |
| Realtime transport | WebSocket through a Fastify adapter | Define protocol and authorization; do not put game rules in socket handlers |
| Database | PostgreSQL 19 | Initial shared database engine; confirm managed-host support before choosing a provider |
| Spatial extension | PostGIS 3.7 | Adopt after spatial proof slice; do not force all game data into geometry |
| Game DB access | `pg@8.23.1` direct typed SQL for authoritative transaction proof; Drizzle 0.45.x remains a candidate | Direct adapter verified in T3.2; migration runner and ORM adoption require separate proof |
| CMS | Payload 4.x | Beta-only isolated POC until stable release and all CMS/security gates pass |
| CMS database adapter | Payload PostgreSQL adapter | Separate CMS database/credentials from game-owned data |
| Player authentication | Better Auth 1.7.x candidate | Integration/security POC required; separate player identity from staff CMS accounts |
| Admin authentication | Payload access control + staff roles | Server-enforced RBAC, least privilege, audited high-risk operations |
| Shared validation | Zod stable line + database constraints | Validate untrusted inputs at boundaries; DB constraints remain authoritative for integrity |
| Client state | Zustand 5 | UI/application state only; never the owner of game rules or authoritative state |
| Server cache state | TanStack Query | API cache and request lifecycle only |
| UI styling | Tailwind CSS 4 + CSS variables/design tokens | Responsive tokens and project-owned visual system |
| Accessible primitives | Radix UI | Use selectively; build game-specific components in the UI kit |
| Icons | Lucide | System actions only; world/game art follows asset pipeline |
| Unit/integration | Vitest | Domain, adapters, schemas, migrations and deterministic simulation |
| Browser E2E | Playwright | Critical user flows and responsive acceptance |
| Quality | ESLint + Prettier + TypeScript checks | Enforced in CI |
| CI | GitHub Actions | Frozen install, checks, tests, build and secret/diff review |
| Local environment | Docker Compose + GitHub Codespaces | Reproducible PostgreSQL/PostGIS and app services |
| Logging | Pino structured logs | Request/correlation IDs; never log secrets or sensitive payloads |
| Telemetry | OpenTelemetry-compatible interfaces | Add exporters/backends after a real deployment target is selected |
| Object storage | S3-compatible interface | Local MinIO for development if needed; production provider remains open |

Exact patch versions must be resolved and pinned together when the foundation is installed. Do not use floating dependency ranges for the core toolchain. The versions above describe the target lines observed on 2026-12-21, not a tested compatibility matrix.

### 3. Database ownership and isolation

Start with one PostgreSQL cluster, but use separate databases and credentials:
- `idle_game`: player identity integration references, characters, progression, inventory, economy, mutable world state and transactional records owned by the game backend.
- `idle_cms`: Payload collections, staff/editorial data, drafts, versions and media metadata.

The CMS must not own or directly mutate authoritative player inventory, currency, character progression, combat state, market settlement or live campaign state. Do not expose game database credentials to Payload. The compiler consumes an approved published snapshot through a narrow interface and emits an immutable bundle.

Use explicit relational tables, foreign keys, unique/check constraints and migrations. JSONB is allowed only for bounded extensible attributes with runtime schema validation; do not create one universal JSON record for the whole game.

PostGIS is intended for spatial geometry, indexing and spatial queries. Canonical game coordinates, units, axes, origin, precision and coordinate-system version must be explicit. Use normal relational columns for non-spatial domain values. Evaluate whether the first spatial slice actually needs PostGIS before making it a mandatory runtime dependency.

### 4. Backend and simulation boundaries

Fastify is the transport/hosting layer, not the game architecture. Keep the following separate:
- domain rules and invariants;
- application commands/use cases and transaction boundaries;
- authoritative persistence;
- simulation clock and deterministic RNG;
- WebSocket/API delivery;
- background workers and scheduled operations.

All player actions that change authoritative state are validated and resolved server-side. Client state is presentation/cache, never proof of ownership or a trusted source of rewards. Commands that can be retried must be idempotent or carry explicit idempotency keys. Economy and inventory changes use transactional boundaries and auditable ledgers.

Use a WebSocket gateway for live presence/updates where required, but do not introduce Socket.IO or a complex event broker until protocol needs justify it. A worker process/thread is introduced only for a measured workload; domain simulation must remain callable as deterministic functions.

### 5. Queues, cache and scaling policy

Do not add Redis, Kafka, RabbitMQ, Kubernetes or a microservice mesh to the initial foundation.

Begin with PostgreSQL transactions, an outbox pattern and bounded worker processes for durable jobs. Add Redis only when a measured need exists for ephemeral coordination, rate limiting, cache or presence. Add a dedicated broker only when throughput, delivery semantics or operational isolation require it. Logical world partitions may be processed by multiple workers, but they must preserve canonical shared-world identity, economy and history.

### 6. CMS and plugin policy

Payload 4 is the selected target, but the current beta line is not a production foundation. As of 2026-12-21, Payload 4.0.0-beta.15 is pre-release and Payload 3.97.0 is the latest stable v3 line. Therefore:
- beta POC runs in an isolated app/database with synthetic data only;
- production content authoring/publishing remains blocked until Payload 4 stable and CMS/security acceptance gates pass;
- verify Node compatibility, PostgreSQL migrations, RBAC, upload controls, draft/version access, export/restore, compiler integration and upgrade path;
- if hard gates fail, evaluate Payload 3 stable or Strapi 5 against the documented fallback criteria rather than forcing the beta into production.

Keep the initial Payload plugin surface deliberately small:
- official PostgreSQL adapter;
- official Lexical rich-text editor only where rich text is needed;
- official S3 storage adapter when object storage is introduced;
- official plugins only when a concrete authoring workflow requires them.

Do not install a broad plugin collection pre-emptively. Avoid plugins that introduce an independent source of truth, arbitrary code execution, hidden runtime dependencies or unnecessary coupling to the player application.

Payload is the authoring/control plane. It publishes validated immutable bundles; the game runtime consumes them without a live CMS dependency. New executable capabilities are code-reviewed, tested and released in the server/runtime; CMS configures only registered, typed capabilities.

### 7. Deferred decisions — intentionally not selected yet

- Production hosting/cloud vendor, CDN and object-storage provider.
- Player account providers, social login and account recovery policy.
- Redis/broker adoption and physical world partition topology.
- 2D/2.5D/3D renderer and map-editor rendering technology (PixiJS, Canvas, SVG or other).
- Pathfinding/routing engine and whether pgRouting is needed.
- Payments, monetization and analytics vendors.
- Error tracking and telemetry hosting.
- Search engine beyond PostgreSQL search until scale and language requirements are measured.
- Full localization platform and translation workflow.

Do not add a dependency for a deferred item until a specific implementation slice requires it.

### 8. Foundation acceptance gates

Before calling the foundation verified:
1. A clean Codespaces/container setup installs from the committed lockfile without manual hidden steps.
2. TypeScript strict checks, lint and production builds pass for all created workspaces.
3. PostgreSQL migrations run from an empty database and can be safely validated on a disposable test database.
4. Game and CMS databases/credentials are demonstrably isolated.
5. A server command validates and commits a minimal authoritative state change transactionally.
6. A deterministic domain simulation returns the same result for the same snapshot, content version, clock and seed.
7. A content fixture is validated, compiled reproducibly and loaded by a runtime consumer without CMS availability.
8. A minimal browser flow works at mobile and desktop viewports.
9. CI runs the same relevant gates on the current commit.
10. Dependency, secret and license review has no unresolved critical blocker.

Until these gates are actually executed on a recorded commit, status remains DESIGN APPROVED / IMPLEMENTING / BLOCKED as appropriate, never VERIFIED.

### 9. Release references checked on 2026-12-21

- Node.js 26 LTS: https://nodejs.org/en/blog/release/v26.13.0
- React versions: https://react.dev/versions
- Vite releases: https://vite.dev/releases
- Fastify releases: https://github.com/fastify/fastify/releases
- PostgreSQL: https://www.postgresql.org/
- PostGIS 3.7: https://postgis.net/2026/10/PostGIS-3.7.0/
- Drizzle releases: https://orm.drizzle.team/docs/latest-releases
- pnpm 12: https://pnpm.io/blog/releases/12.0
- Payload releases: https://github.com/payloadcms/payload/releases
- Better Auth changelog: https://better-auth.com/changelog


## Adaptive Game Core and capability-extension architecture — 2026-12-21

**Status: APPROVED DESIGN DIRECTION; implementation NOT STARTED.** This section defines how the game understands, validates, executes and exposes new functionality. It supersedes narrower client-first or single-player assumptions in earlier introductory sections. It is a design contract, not an implementation claim.

### 1. The runtime does not guess what a feature means

The game must never infer executable behavior from a feature name, description, CMS label or arbitrary data. A feature becomes executable only through an explicit, versioned contract understood by the runtime.

Every feature has two complementary parts:

- **Executable capability:** reviewed code implementing behavior and declaring inputs, outputs, state effects, permissions, failure modes and compatibility.
- **Feature definition/composition:** validated data selecting and configuring registered capabilities, defining when they are available, how they connect to other definitions, and how they are presented to players.

CMS can compose only capabilities registered by the deployed runtime. A description such as “perform a ritual” is explanatory content, not executable logic. The ritual must reference known actions, conditions, costs, effects, targets and state transitions.

### 2. Layered architecture and ownership

Use these logical layers; they do not imply one package, process or microservice per item:

1. **Platform primitives:** identity, stable IDs, schemas, clock, seeded RNG, units, localization, permissions, persistence ports, telemetry and error/result conventions.
2. **Game Core:** deterministic execution contracts, command/query handling, event envelope, capability registry, state-transition orchestration, transaction boundaries and compatibility checks. Core provides mechanisms; it does not contain every game rule.
3. **Domain blocks:** World, Characters, Items, Gathering, Crafting, Combat, NPCs, Economy, Quests and other cohesive domains. Each owns its rules, data, invariants and public contracts.
4. **Registered capabilities:** small executable operations exposed by a domain, such as inventory reservation, resource gathering, status application, trade quotation or production start. Names are illustrative, not final APIs.
5. **Declarative definitions:** versioned content and rules composing registered capabilities through typed inputs, selectors, conditions, triggers, effects, transitions, schedules and limits.
6. **Application surfaces:** player UI, admin UI, API and background orchestration. They submit commands or render available interactions; they do not implement authoritative rules.
7. **Adapters/infrastructure:** PostgreSQL, object storage, transport, queues, Payload and telemetry providers behind explicit ports.

A domain block owns its data and mutations. Other blocks use its public commands, queries and events rather than directly writing its tables. Core coordinates contracts and execution but must not become a universal god-object.

### 3. How the game understands a new feature

Every runtime capability registers a machine-readable descriptor consumed by validation, the content compiler, admin tooling, runtime dispatch, diagnostics and compatibility checks. A descriptor declares, as applicable:

- stable capability ID, semantic version, owning domain and lifecycle status;
- purpose/help/localization keys;
- typed input and output/result schemas, defaults and allowed values;
- target/selector types and required entity capabilities;
- preconditions, permissions and authorization context;
- state read/write scope and owning domain;
- emitted and consumed domain events;
- deterministic/RNG requirements and time semantics;
- transaction/atomicity requirements and idempotency policy;
- resource budgets, limits, timeout and retry classification;
- typed failure codes and recoverability;
- content schema/runtime compatibility range;
- player interaction/presentation contract where applicable;
- fixtures, invariants and observability metadata.

The implementation is registered against the descriptor at build/startup. Startup validation fails closed if an implementation is missing, duplicated, incompatible or violates declared dependencies. A CMS record containing a capability ID never makes that capability executable by itself.

### 4. Commands, queries, events and state transitions

Keep interaction contracts distinct:

- **Command:** asks an authoritative domain to attempt a state change. It is validated, authorized and may fail with a typed result.
- **Query:** reads an authorized view without mutating state.
- **Domain event:** records a fact that has already occurred. Consumers must not reinterpret it as permission to repeat the original mutation.
- **State machine/workflow:** defines allowed states and transitions using registered commands, conditions and effects, with bounded execution and explicit ownership.
- **Presentation/interaction definition:** tells clients how to display a supported interaction and collect typed player input. It cannot grant authority or bypass server validation.

Commands carry an actor, target, typed input, correlation/causation IDs, expected version where concurrency matters, idempotency key where retries are possible, and typed result. The application layer routes commands to the owning domain. Domain logic validates invariants; persistence adapters commit state atomically. Events are emitted only after the state change commits; use an outbox or equivalent reliable delivery pattern when cross-process delivery is needed.

Queries must not hide mutations. Events must not become unvalidated remote procedure calls. Cross-domain workflows must be explicit, observable and recoverable rather than hidden chains of direct imports.

### 5. How players interact with a new feature

A feature is not player-interactable merely because it exists in CMS. Its domain exposes an interaction contract discoverable by the client.

1. Runtime determines available interactions for the actor, target, location, state and content version.
2. Server returns a typed interaction description: stable interaction ID, localized label/help, icon/media reference, input schema, target requirements, availability state and optional disabled reason.
3. Client renders an appropriate known UI pattern: button, menu, form, choice list, progress view, dialogue, map action or another registered presentation component.
4. Player submits a command with the interaction ID and typed input.
5. Authoritative server re-evaluates preconditions, permissions, costs, range, cooldowns, inventory and current state. Client availability is advisory, never trusted.
6. Owning domain commits or rejects the command and returns a typed result; client updates from authoritative state/events.
7. Action is logged and observed according to its risk and domain requirements.

Presentation components are a controlled registry too. Content may select/configure supported components, but cannot inject arbitrary client JavaScript, HTML or privileged actions. Unknown interaction/presentation versions produce a safe unsupported state, not guessed behavior.

A feature using existing interaction patterns can become usable without a bespoke client rewrite. A genuinely new interaction pattern requires a reviewed client capability and release; content can configure it afterward.

### 6. Three change levels and extension lifecycle

**Level A — content:** new objects, NPCs, recipes, dialogue, quests, locations, rewards, encounters and other definitions using existing schemas/capabilities. No runtime code change.

**Level B — composition/configuration:** new combinations of registered conditions, actions, effects, formulas, transitions, schedules and presentation patterns within supported limits. No runtime code change; content validation, preview and publication are required.

**Level C — new executable capability or invariant:** behavior the runtime cannot perform, a new domain state model, command semantics, interaction primitive, protocol or persistence invariant. Requires code, review, tests and deployment. After deployment, the capability is registered and its safe parameters become configurable through CMS.

Lifecycle:

Problem/use case → domain ownership → contract and acceptance criteria → capability implementation → tests → registry integration → admin schema/editor → content composition → compiler validation → immutable release → compatible runtime deployment → player interaction → telemetry/review.

For existing functionality, preserve public contracts where possible. Breaking changes require a new contract version, explicit content/save/state migration, a bounded compatibility window where practical, and removal of the old version only after usage and migration are verified.

### 7. Module manifests and dependency graph

Each domain module declares stable module ID, version, owner, lifecycle, provided capability IDs/versions, consumed contracts/events, owned schemas and migrations, persistence ownership, transaction boundaries, permissions/admin contributions, required platform/runtime versions, publication dependencies and compatibility range, tests/fixtures and diagnostics.

The registry validates the dependency graph. Reject missing dependencies, duplicate capability IDs, unsupported versions and circular dependencies. Optional integrations declare degraded behavior. Registration order must be deterministic and must not depend on filesystem discovery order or hidden side effects.

Do not create a package for every entity or capability. A domain block may register many capabilities. Split a block only when ownership, release cadence, scaling, security boundary or team responsibility justifies it.

### 8. Declarative mechanic composition and safety

The typed composition layer may include selectors, predicates, actions, effects, formulas with typed operands, triggers, event subscriptions, state machines, bounded workflows, schedules, cooldowns, limits, eligibility rules and interaction definitions.

Rules need explicit execution order where order matters, cycle detection, maximum steps/depth, execution budgets, recursion protection and clear error semantics. Avoid arbitrary loops and unbounded graph traversal. Formula evaluation must be deterministic under declared inputs and must not expose filesystem, network, process, database or secret access.

The compiler statically validates schemas, references, capability versions, type compatibility, dependency closure, cycles, numeric bounds and permissions. Representative simulations validate behavior static checks cannot prove. High-risk economy, inventory, combat and world mutations retain code-owned invariants and authoritative transactional enforcement.

No arbitrary JavaScript/TypeScript/SQL/shell or unrestricted scripts in CMS. A future sandboxed language requires a separate security, determinism, resource-isolation and compatibility decision; it is not assumed by this design.

### 9. Data ownership, transactions and consistency

- Each domain block owns its authoritative records and mutation rules.
- Core owns shared execution contracts, not a universal entity table or all domain data.
- Cross-domain writes occur through explicit application workflows and domain commands.
- Atomicity is guaranteed within a defined transaction boundary. Cross-domain/process workflows use explicit state machines, outbox/inbox, idempotency and compensating actions where distributed transactions are unavailable.
- Player inventory, currency, market settlement and shared-world mutations are server-authoritative.
- CMS owns authored definitions and approved configuration; it does not own live stock, player saves, combat ticks or transactional world state.
- Client caches/local persistence are projections or offline conveniences, never authority for shared multiplayer state.
- Persisted contracts have schema/version and documented migration/recovery policy.

### 10. Performance, stability and evolution

Avoid both a giant generic engine and a framework-heavy plugin maze.

- Use direct typed calls inside a process for synchronous domain operations; use events for decoupled reactions/integration, not every function call.
- Avoid reflection-heavy dispatch in hot loops. Resolve capability IDs to validated handlers during startup/compilation and use prevalidated runtime structures.
- Compile authored graphs/expressions into bounded execution representations; do not repeatedly parse CMS JSON on every tick.
- Cache immutable bundles and derived indexes by content version/hash.
- Keep runtime state separate from immutable definitions; use snapshots/checkpoints and bounded deterministic replay only where justified.
- Profile representative workloads before adding workers, Redis, queues, microservices or distributed simulation.
- Observe command latency, capability failures, queue lag, simulation duration, state conflicts, bundle compatibility and module health.
- Modules declare resource limits and failure behavior. Optional non-critical modules may degrade in isolation; a required capability missing from a bundle blocks activation rather than corrupting the world.
- Use feature flags and staged rollout for risky behavior, with explicit rollback and data-migration constraints.

### 11. Required tests for new or changed capabilities

Define tests appropriate to the capability for descriptor/schema validation and registry uniqueness; valid, invalid, boundary and unauthorized inputs; deterministic outputs with fixed clock and seeded RNG; state invariants; transaction rollback and concurrent updates; duplicate/retry/idempotency behavior; event delivery/replay and consumer idempotency; compiler compatibility and dependency validation; interaction discovery/submission and stale/forged client input; migrations/rollback; and bounded runtime cost/failure isolation for hot or high-risk capabilities.

A capability is not VERIFIED because it registers or appears in admin. Verification requires tests run against a specific commit in an executable environment.

### 12. First architecture proof

Extend the neutral World → Settlement → Location → Environment Object + NPC + Item/Resource proof with one actual player interaction:

- client inspects a placed object and receives typed available interactions;
- one interaction is submitted as an authoritative command;
- owning domain validates and commits a bounded state change;
- a domain event/result updates the client view;
- interaction is configured through registered primitives and published content;
- runtime works with CMS unavailable and safely rejects unsupported capability/content versions.

Keep the first interaction deliberately small (for example, inspect a neutral resource object and perform a bounded gather action if that domain is in the slice). Do not implement combat, a general scripting language or all interaction widgets in this proof.

### 13. Non-goals

- No automatic semantic understanding of arbitrary feature descriptions.
- No arbitrary code execution from CMS.
- No universal entity/component database abstraction that erases domain ownership.
- No event bus for every internal method call.
- No microservice/plugin process per game block.
- No promise that every future feature can be added without code; new code capabilities must be isolated, registered, reusable and then configurable.
- No implementation or verification claim until code and tests exist.

## Executable Game Core proof — 2026-12-21

**Status: VERIFIED for the initial scoped in-memory proof on commit `fbb27bc29baa34d3bbbb5f431914988504160f4c`.** The later reliability-hardening changes are tracked separately below and require their own CI evidence. Code lives in the existing repository under `packages/game-core`, `packages/game-content`, `packages/world-domain` and `apps/server`. This is the first implementation slice of the approved adaptive-core direction.

### Implemented contract

- **Capability registry:** stable capability ID, integer version, owning domain, title, runtime input guard, player interaction metadata and an executable handler. Duplicate/invalid IDs and invalid metadata are rejected. Registered descriptors are frozen.
- **Content compiler:** validates schema version, unique interaction IDs, capability existence and exact capability version; emits an immutable versioned bundle with a deterministic FNV-1a fingerprint. The fingerprint is for stable fixture identity, not a cryptographic signature or security boundary.
- **Discovery:** the application surface returns only published interactions whose target kind matches the current world object.
- **Command boundary:** the submitted interaction ID selects a published definition. The client does not submit a capability ID or player ID. The server-side application receives an authenticated actor context, derives the capability from the published definition and passes the actor identity to the handler.
- **Domain ownership:** capability handlers call the world domain. The domain does not import or interpret registry IDs; it receives a typed resource kind and enforces target compatibility, availability and expected world version.
- **Persistence port:** the repository contract commits shared-node depletion, the authenticated player's inventory update and the idempotency receipt as one atomic operation. Idempotency keys are scoped to the authenticated player.
- **Extension proof:** wood and berry gathering use the same registry, compiler, discovery and command path. Adding the second registered capability does not require changing Game Core or the content compiler.

### Deliberate limits of this proof

- Both in-memory and PostgreSQL repository adapters now exist. PostgreSQL 19 CI verifies atomic resource/inventory/receipt transactions, contention, rollback, child-process termination with an open transaction, and durable receipt replay from a fresh process. Host/kernel crash recovery, production pool lifecycle, migration rollout/rollback, failover and load remain unverified.
- The actor is supplied by the trusted application boundary; HTTP transport, session authentication and authorization middleware are not connected.
- Content is a typed fixture standing in for validated CMS output. Payload authoring, publishing, immutable bundle distribution and CMS-offline runtime are not yet integrated.
- The registry does not yet implement dependency graphs, permission policies, budgets, migrations or general workflow composition.
- The domain example omits spatial range, tool/skill requirements, resource regeneration, inventory capacity and concurrent multi-process conflict handling.
- No production claim is made. The fingerprint is not a signature. The pnpm lockfile is committed and verified with frozen installation.

### Focused verification cases authored

1. Discovery returns only the interaction matching the selected object's kind.
2. A registered interaction executes through its capability handler and owning domain.
3. The resource node and the authenticated player's inventory change together.
4. Repeating the same request replays its receipt without duplicating the reward.
5. Reusing a client idempotency key under another authenticated player does not collide.
6. Stale world versions, unpublished interactions, unsupported targets and missing actor identity are rejected.
7. The second capability works through registration/content without a Game Core change.
8. The compiler rejects an unregistered capability.

The tests are authored but must not be labelled passed until CI or a real Node/pnpm environment executes them on the recorded commit. The GitHub Actions workflow is configured to install dependencies and run typecheck/tests; its result is the next verification gate.


### Verification record — CI 2026-12-21

**Status: VERIFIED for the scoped in-memory proof on commit `fbb27bc29baa34d3bbbb5f431914988504160f4c`.** GitHub Actions run: https://github.com/PandaGarry/IDLE-V2/actions/runs/50855077570

- Environment: Ubuntu 26.04 runner, Node.js 22.24.0, pnpm 10.26.1.
- Dependency install: `pnpm install --frozen-lockfile` — passed with the committed lockfile.
- TypeScript strict typecheck — passed.
- TypeScript build — passed.
- Node test suite — 7 passed, 0 failed.
- Scope: registry/content compiler/application boundary/world domain/in-memory repository fixture.

This is not a PostgreSQL durability, HTTP/auth integration, Payload CMS, browser UI, spatial, concurrency-across-processes or production-scale verification. The verified commit is the exact commit above; later documentation-only commits do not retroactively change that evidence.


## Core reliability hardening — 2026-12-21

**Status: VERIFIED for the scoped in-memory reliability refinement on code commit `8f400f8ca8bd6ee06ed70927e48af0265a609f26` (GitHub Actions run 50858097204, 2026-12-21).**

### Correctness issue found and addressed

The first implementation stored the entire historical world snapshot inside an idempotency receipt. Replaying a previously successful command after later world mutations could therefore return an older snapshot to the caller. A client applying that response could temporarily regress its local view.

The receipt now stores only the immutable command outcome (gathered item/amount and committed world version). A replay reads and returns the repository's current world snapshot. The repository commit result is explicit: committed, duplicate or conflict. If an identical concurrent request wins after the caller's initial receipt lookup, the caller resolves the stored receipt and returns a replay rather than incorrectly surfacing a world conflict.

### Persistence adapter contract

Every adapter must provide these semantics:

1. Atomically compare the expected aggregate/world version.
2. Atomically persist the resulting domain state and idempotency receipt.
3. Enforce uniqueness of the idempotency key within its declared scope.
4. Distinguish a duplicate receipt from an optimistic-concurrency conflict.
5. Return a receipt independently from the latest world snapshot.
6. Never expose partially committed inventory/resource changes.
7. Keep returned values isolated from internal mutable storage.

The in-memory adapter is a reference implementation only. PostgreSQL must prove these semantics with transactions, uniqueness constraints and concurrent integration tests before being considered equivalent.

### Focused regression coverage added

- Replaying an earlier command after a later world mutation returns the latest snapshot, not the historical one.
- A simulated concurrent identical commit resolves through the persisted receipt and does not double-award the resource.

CI on the exact code commit passed frozen dependency installation, strict typecheck, TypeScript build and all 9 tests (9 passed, 0 failed). The evidence covers the in-memory adapter and simulated duplicate-commit race, not real multi-process PostgreSQL concurrency. Run: https://github.com/PandaGarry/IDLE-V2/actions/runs/50858097204

### Technical refinement plan (T3)

The next work is deliberately a hardening sequence, not feature expansion.

**T3.1 — Domain and repository contract**
- Validate world-state invariants at adapter boundaries.
- Make idempotency scope explicit in the contract and tests.
- Specify conflict/retry semantics and transaction ownership.
- Add tests for duplicate keys, optimistic conflicts, defensive copies and invalid persisted state.
- Exit: domain invariants and repository contract are executable and adapter-independent.

**T3.2 — PostgreSQL adapter**
- Driver selected for the isolated proof: node-postgres pg 8.23.1 with @types/pg 8.23.1 (MIT). Current official compatibility documentation includes Node 22. This is a POC dependency decision, not a blanket production stack approval.
- Use direct parameterized SQL for this small adapter; defer ORM/query-builder selection until the CMS and broader schema proof.
- Refactor the repository port to asynchronous methods before adding network-backed persistence; the current synchronous interface is intentionally limited to the in-memory proof.
- Create minimal game-owned schema for resource-node aggregates, player inventory aggregates/items and idempotency receipts.
- Use one transaction for compare-and-swap/version check, resource decrement, inventory increment and receipt insert.
- Enforce uniqueness and check constraints in PostgreSQL; do not rely on TypeScript validation alone.
- Define lock ordering and bounded retry policy for serialization/deadlock conflicts. A transaction must use one checked-out pg Client for every statement and release it in finally; do not use pool.query for multi-statement transactions.
- Exit: integration tests prove atomicity, rollback, duplicate replay, two-player contention and concurrent last-resource contention against a real PostgreSQL service.

**T3.3 — Failure and recovery**
- Inject failures before commit, during transaction and after commit-before-response.
- Verify retry after ambiguous client outcome returns the original receipt and current state.
- Verify process restart preserves state and receipts.
- Exit: no duplicate rewards, lost inventory updates or partial resource depletion.

**T3.4 — Contract and performance verification**
- Add property/invariant tests for non-negative resources/inventory, monotonic world version and exactly-once effect per idempotency key.
- Benchmark only representative repository operations after correctness gates pass.
- Record baseline latency/throughput and contention behavior; optimize measured bottlenecks only.
- Exit: measured results and accepted limits documented, no speculative infrastructure.

**T3.5 — API boundary**
- Only after repository semantics are stable, add the smallest transport adapter and real authenticated actor injection.
- Validate untrusted request payloads at runtime; never trust client-supplied actor, capability or authorization claims.
- Exit: HTTP integration tests cover authentication, authorization, stale commands, duplicate requests and error mapping.

**Explicitly out of scope until these gates pass:** more gameplay capabilities, CMS admin UI, map editor, distributed simulation, Redis/queues/microservices and large-scale load claims.


### Aggregate-boundary refinement — CI verified 2026-12-21

**Status: VERIFIED for the in-memory contract on code commit `9abbd73408d5f7be8a61ba40793cfc0f3f8f27c4`.** GitHub Actions: https://github.com/PandaGarry/IDLE-V2/actions/runs/50858641456

The first proof used one global world version. That would create false conflicts: an unrelated action on one resource node could stale a command against another node. The model now uses:

- a version per resource node, so optimistic concurrency is scoped to the contested resource;
- a version per player inventory, so inventory ownership and update history are explicit;
- atomic repository operation semantics that update one node and increment one player's item count without replacing unrelated node or inventory records.

Idempotency receipts now bind the result to the original player, target and resource kind. Reusing the same key for a different command is rejected. Player-scoped keys are encoded as a JSON tuple rather than concatenated with a delimiter, avoiding ambiguous key collisions.

The in-memory adapter validates persisted world snapshots on construction, including stable node IDs, supported node kinds, non-negative integer quantities, positive node versions, and valid player inventory versions/items.

**CI evidence:** frozen dependency install, strict TypeScript typecheck, TypeScript build and 11 tests passed (11 passed, 0 failed). The suite includes target-local version behavior, current-snapshot replay, simulated concurrent duplicate resolution, mismatched idempotency-key reuse rejection and invalid persisted-state rejection.

**Historical limit:** this statement described the initial in-memory-only milestone and is superseded by the PostgreSQL T3.2/T3.3 verification record below.


### PostgreSQL driver decision record — 2026-12-21

**Status: IMPLEMENTED AND CI-VERIFIED for the bounded T3.2 PostgreSQL proof.**

Use node-postgres (`pg@8.23.1`) with TypeScript declarations (`@types/pg@8.23.1`) for the first isolated adapter. Reasons: official compatibility documentation lists Node 22; the package is MIT-licensed; it provides a small low-level API with connection pooling and explicit transaction control. This keeps transaction boundaries visible and avoids choosing an ORM before the CMS/database integration proof.

Transaction discipline is mandatory: acquire one client from the pool, issue BEGIN/queries/COMMIT or ROLLBACK on that same client, and release it in a finally block. The library documentation explicitly warns not to distribute transaction statements through pool.query. Sources: https://node-postgres.com/ and https://node-postgres.com/features/transactions

The repository port was converted to asynchronous methods before introducing the PostgreSQL adapter. Both the in-memory and PostgreSQL adapters implement this contract; database I/O is not disguised behind synchronous wrappers.

Exact candidate versions and MIT licenses: https://www.npmjs.com/package/pg and https://www.npmjs.com/package/@types/pg


### T3 implementation and verification reconciliation — 2026-12-21

This status supersedes the earlier prospective T3 checklists and the initial in-memory-only limitation above. The detailed milestone checklist and acceptance boundaries are maintained in `docs/ROADMAP.md`.

| Slice | Status | Evidence / remaining boundary |
|---|---|---|
| T3.1 Domain and repository contract | VERIFIED | Target-local versions, player inventory aggregates, idempotency binding/replay and validated in-memory state. |
| T3.2 PostgreSQL adapter and migrations | VERIFIED | Async repository port, atomic PostgreSQL transaction, safe constraints, advisory-lock/checksum migration runner and PostgreSQL 19 CI integration. |
| T3.3 Failure and recovery | VERIFIED for bounded proof | Process restart, lost-response retry, transaction rollback, dropped connection/backend termination and concurrent contention covered. Production failover and real network-level ambiguous acknowledgement remain open. |
| T3.4 Invariants and bounded reads | VERIFIED within proof scope | fast-check generated command sequences, safe-integer overflow regressions, bounded projections and repeated diagnostic benchmarks including same-node and shared-inventory contention. Production-like performance envelope is not verified. |
| T3.5 Authenticated HTTP boundary | IMPLEMENTING; HTTP/auth/runtime end-to-end POC VERIFIED | Fastify 5 + Zod, Better Auth HTTP handler, cookie session validation, trusted-origin checks for game commands, isolated PostgreSQL auth schema, composed server lifecycle and revocation tests. Durable player mapping and production deployment hardening remain open. |

**Latest complete CI evidence:** authenticated runtime source/test commit `f08e1a0b7e1da6cbe9338055566d876f23ee22bb`, PostgreSQL 19 CI run [50873841486](https://github.com/PandaGarry/IDLE-V2/actions/runs/50873841486): strict typecheck/build and **55 tests passed, 0 failed, 0 skipped**.

`startGameServerRuntime` waits for PostgreSQL connectivity and migrations before listening, exposes sanitized dependency health and closes HTTP before the game pool. `startAuthenticatedGameServerRuntime` composes this with Better Auth, its own isolated `auth` schema/pool and trusted-origin validator; health covers both pools and shutdown closes the listener before either pool. Better Auth HTTP routes preserve cookie headers. Cookie-authenticated state-changing game commands validate Origin/Referer through Better Auth's trusted-origin policy; untrusted browser origins are rejected, while requests without browser origin metadata remain available to non-browser clients. The end-to-end PostgreSQL 19 test signs up over HTTP, uses the cookie session to discover and execute a gather command, verifies untrusted-origin rejection, signs out and confirms revocation. A separate test proves session persistence across auth-runtime restart. Auth pool errors are handled; insecure cookies are permitted only for local POC hosts, while Secure cookies are the default. The account-to-character resolver is now backed by the game-owned `game_account` / `player_character` tables and the shared PostgreSQL runtime repository; see the T3.6 section below for the bounded CI evidence. Offline settlement remains unimplemented.

**Dependencies now pinned and lockfile committed:** `pg@8.23.1`, `@types/pg@8.23.1`, `fast-check@4.11.0`, `fastify@5.12.10`, `zod@4.6.7`, `better-auth@1.7.31`. Fastify/Zod remain transport-only; Better Auth remains an adapter at the HTTP boundary. The game domain and repository contracts do not import authentication code.

**Expanded contention benchmark:** workflow [50869241671](https://github.com/PandaGarry/IDLE-V2/actions/runs/50869241671), PostgreSQL 19 / Node 22.24.0, 5,000 nodes, 500 inventories, 10,000 items, eight workers and 800 operations per write scenario. Independent node/player writes measured p50/p95/p99 5.595/12.356/14.970 ms at 1,185.71 ops/s. Same-node optimistic retry without backoff measured 22.632/97.011/155.613 ms at 244.80 ops/s and 7.40 attempts per success. A benchmark-only exponential 2–20 ms backoff plus small worker jitter measured 2.213/85.044/191.927 ms at 429.84 ops/s and 2.03 attempts per success; median and throughput improved, while p99/max worsened. Shared-player-inventory contention across independent nodes measured 5.502/18.868/30.603 ms at 996.78 ops/s. These loops are benchmark harnesses, not production retry logic; evaluate tail latency, retry/time budgets and same-player serialization under controlled hardware before changing runtime behavior.

**Benchmark interpretation:** the earlier isolated workflow attempt on the pre-refresh lockfile commit failed during frozen dependency installation, before benchmark execution; it was a dependency-lock mismatch, not a benchmark assertion or runtime failure. The lockfile has since been regenerated and the expanded benchmark completed successfully on the corrected lockfile. All figures remain diagnostic shared-runner observations, not production capacity, SLOs or acceptance thresholds.



### Authentication provider decision — 2026-12-21

**Status: APPROVED FOR AN ISOLATED PROOF OF CONCEPT; NOT YET PRODUCTION-APPROVED.**

Select **Better Auth 1.7.31** as the preferred authentication/session candidate for the first integrated proof. This is a bounded POC decision, not permission to couple the Game Domain to Better Auth.

Reasons:
- The official integration guide documents Fastify request handling and server-side session lookup through `auth.api.getSession`.
- The official PostgreSQL adapter supports a direct `pg.Pool`, matching the current database driver without introducing another ORM solely for authentication.
- The default model is database-backed cookie sessions with session revocation and origin/CSRF protections. This fits a browser-first game client better than making bearer tokens the default.
- The current provider-neutral HTTP boundary can remain the only point where the session becomes an authenticated game principal.

**POC integration constraints:**
1. Pass the complete incoming Node request headers to the auth adapter; do not limit the contract to `Authorization`, because cookie sessions are the default.
2. Resolve the Better Auth user/account ID to a game-owned player/character identity on the server. Never equate `user.id` with a character ID by assumption, and never accept the selected player ID from an untrusted body.
3. Keep authentication tables in a dedicated PostgreSQL `auth` schema. Better Auth owns its schema generation/migrations; game-domain migrations must not alter auth-owned tables. A dedicated pool/search path or explicit schema-qualified Kysely dialect must prevent auth queries from leaking into the game schema.
4. Keep cookie sessions HTTP-only, Secure in production and SameSite=Lax unless a documented client requirement proves otherwise. Keep CSRF and origin validation enabled. Use exact trusted-origin/CORS allowlists; never wildcard credentialed origins.
5. Do not enable the Better Auth Bearer plugin by default. Its own documentation warns that bearer-token handling requires careful security design. Native-client token support is a separate review.
6. Do not add Redis/session cache or stateless JWT sessions in this POC. First verify database-backed session validation, expiry, revocation and multi-instance behavior.

**Production approval gates:** real session creation and validation; expiry/revocation; account-to-character ownership mapping; trusted-origin and CSRF tests; secret configuration/rotation; auth-schema migration and rollback ownership; reverse-proxy IP/header trust; rate limits; and graceful lifecycle under multiple server instances.

Official references checked 2026-12-21:
- Better Auth Fastify integration: https://better-auth.com/docs/integrations/fastify
- Better Auth PostgreSQL adapter: https://better-auth.com/docs/adapters/postgresql
- Better Auth session management: https://better-auth.com/docs/concepts/session-management
- Better Auth security/CSRF/trusted origins: https://better-auth.com/docs/reference/security
- Better Auth changelog (1.7.31 released 2026-12-18): https://better-auth.com/changelog


## Account-to-character ownership and single-character policy — 2026-12-21

**Status: OWNER-APPROVED PRODUCT RULE; durable ownership and authenticated HTTP sub-slice VERIFIED; offline settlement NOT IMPLEMENTED.**

The current account policy is one account → at most one created playable character. The account's character-selection UI presents three slots: one available slot and two empty locked slots. The locked slots do not represent owned characters and cannot receive progression or rewards.

### Required authoritative invariants

1. A game account can own no more than one playable character under the current policy. Enforce this with a game-owned database constraint/transactional creation flow, not only client validation.
2. Character creation is authenticated and server-authorized. The server resolves the account to its sole character; clients cannot submit or switch an arbitrary character/player ID.
3. All game commands, inventory/progression mutations, and offline reward settlement operate on that resolved character identity.
4. Offline time is evaluated and settled only for the one owned character. There is no multi-character scheduler, background accrual, catch-up queue, or reward path for the two locked slots.
5. Repeated or concurrent character-creation requests must be idempotent or resolve to the already-created character; they must never create a second character.
6. Account identity, game-player identity, and character identity remain explicit concepts; do not assume Better Auth's user ID is a character ID.
7. The three-slot UI is a projection of account/character ownership state. It is not an authority and must not unlock a slot by local state manipulation.

### Data and transaction direction

Implemented in `packages/world-domain/migrations/0002_account_characters.sql`: game-owned account and character records, a per-account character limit defaulting to one, unique `(owner_account_id, slot_index)`, and a database trigger/transactional account-row lock. `PostgresCharacterRepository` creates and resolves the owned character. The authenticated runtime exposes account slot read/create routes; see the T3.6 verification record below.

The two locked slots are reserved capacity only. Unlock rules, monetization, extra-character support, character deletion/recreation/transfer, and support exceptions are out of scope and remain undecided. Do not build speculative multi-character abstractions or offline processing for unused slots.

### Acceptance tests required before marking implemented

- First authenticated creation creates exactly one character and binds it to the account.
- A second sequential creation attempt cannot create another character.
- Concurrent creation requests for the same account leave exactly one character and one ownership binding.
- Authenticated requests resolve the same character without accepting a client-supplied character ID.
- A different account cannot read or mutate that character.
- Offline evaluation/settlement targets only the account's sole character and is bounded, deterministic, and idempotent across retries/restarts.
- Locked slots remain empty and cannot be selected, progressed, or used as reward recipients.

This decision refines the previously open durable account-to-character mapping in T3.5; it does not make the Better Auth POC production-ready or close the remaining authentication/deployment security gates.

### Character-slot persistence refinement — 2026-12-21

The one-character rule is a **current policy limit**, not a permanent one-to-one schema assumption. The persistence model must retain stable slot capacity for three positions and enforce the current limit through an authoritative per-account character_limit (default 1, bounded by the three designed slots). Characters are unique by (owner_account_id, slot_index), not by owner_account_id alone. A database trigger/transactional account-row lock enforces the configured limit and prevents concurrent creation from exceeding it. Slots above the current limit project as empty/locked; they are not persisted characters.

Do not add a permanent UNIQUE(owner_account_id) constraint to player_character: that would make a future, explicitly approved multi-character policy require an avoidable schema redesign. Conversely, do not raise the current limit or expose additional creation routes without a separate owner decision. Creation must be atomic, account-scoped and concurrency-safe; retries while the current limit is one resolve to the already-created character. Future multi-character creation must introduce request-level idempotency before enabling additional slots.


## T3.6 — Authenticated account and character boundary — VERIFIED (bounded integration proof)

The game PostgreSQL runtime now composes `PostgresCharacterRepository` alongside `PostgresWorldRepository`. The authenticated HTTP runtime includes the game-owned `0002_account_characters` migration and injects the same repository into the account routes. Better Auth remains isolated in its own schema and only authenticates the account; it does not own character records.

The authenticated principal is now an account with an optional server-resolved character:
- `accountId` comes from the Better Auth session and is retained even before character creation.
- `playerId` is resolved server-side from `player_character.owner_account_id`; it is optional until the account creates its character.
- `GET /v1/account/characters` returns the three-slot projection.
- `POST /v1/account/characters` accepts only `displayName`; strict request validation rejects client-selected account/character/player IDs.
- Gameplay routes reject an authenticated account without a character using `409 CHARACTER_REQUIRED`. Account-only authentication does not grant gameplay access.
- The account repository and gameplay application share the game runtime's PostgreSQL pool; no second character-data pool is created.

The current schema policy remains one character by default, with three projected positions and two locked empty positions. The database row lock and trigger remain authoritative. Additional slots are not enabled.

**Verification:** final code commit `fc7715fa840876f17dfe0a22bb4bfeec5f089150`; PostgreSQL 19 GitHub Actions run [50882909986](https://github.com/PandaGarry/IDLE-V2/actions/runs/50882909986) passed frozen install, strict typecheck, build and 57 tests (57 passed, 0 failed, 0 skipped). The bounded composed flow covers account-only session access, the three-slot projection, rejection of client-selected identity, character creation, idempotent repeated creation, second-account isolation and subsequent gameplay access. This does not close production auth hardening, email verification/delivery, rate limits, deployment/proxy policy, offline progression.


## Offline progression implementation gate — DESIGN CLARIFICATION (2026-12-21)

Offline progression is a planned runtime capability, **not the next implementation task**. The current codebase does not yet define an Idle assignment/activity contract or representative offline-safe mechanic; the gathering proof is not a complete gathering system and must not be treated as an offline activity.

The future boundary is a pure bounded evaluator over (character/activity snapshot, elapsed time, pinned content version, explicit clock/RNG inputs) → (proposed state delta, deterministic report). Persistence commits the delta transactionally and idempotently. The orchestrator coordinates versioned activity evaluators; each gameplay domain owns its online/offline transition rules. New mechanics add their own evaluator only after the online mechanic and its invariants exist. No generic background scheduler, parallel character accrual, CMS runtime call, or arbitrary script execution is introduced now.

**Start gate:** at least one concrete Idle activity has an approved assignment contract, online transition, state ownership, reward semantics and deterministic fixtures. Until then, offline settlement remains NOT STARTED. The next platform slice is the content validation/compiler → immutable bundle → runtime consumer and isolated CMS acceptance proof, not offline simulation.


## Content compiler hardening — VERIFIED (bounded compiler proof)

The compiler is a server/build-time package and remains independent of Payload/Strapi. It now validates unknown input at runtime, rejects extra fields and malformed stable IDs/versions/labels, verifies registered capability versions, sorts interactions by stable ID and computes a SHA-256 content hash over canonical JSON. Volatile build metadata is not included in the hash input. This closes the initial proof's weaker 64-bit non-cryptographic fingerprint and order-sensitive serialization.

CI evidence: code commit `d41bfe8082abf40df2ce1cc169b0c4bf2713c504`; PostgreSQL 19 workflow [50896932874](https://github.com/PandaGarry/IDLE-V2/actions/runs/50896932874), frozen install, strict typecheck/build and **59 tests passed, 0 failed, 0 skipped**.

The compiler does not yet implement the full content graph, asset/localization checks, CMS publish hooks, manifest/changelog, bundle storage/distribution or runtime bundle loader. Those remain the next content-pipeline acceptance slices. Payload 4 beta and Strapi 5 Community must be compared using the same bounded model and fixtures; the CMS remains outside the authoritative gameplay runtime.


## Greenfield Nakama proof — configuration and evidence correction (2026-12-22)

This section records the actual experimental configuration, not a production stack approval.

- Nakama server is pinned to `3.43.0`; TypeScript runtime uses `nakama-common#v1.50.0` and TypeScript `5.9.3`.
- Superseded database note: the initial experiment used CockroachDB based on older install-page wording. The active database decision is one PostgreSQL 17.12 server with separate Nakama/Payload databases and login roles. See the consolidated decision at the end of this document.
- Payload CMS uses a separate PostgreSQL `17.12-alpine` service/database. The two databases are intentionally isolated; Payload's PostgreSQL is not Nakama's persistence layer.
- The Nakama Docker builder currently runs content compiler tests, content generation and TypeScript compilation. `tsconfig.json` now contains `types: []` to prevent TypeScript from auto-loading an unrelated ambient `require-from-string` type package. The prior run `50910279644` failed before image build at TS2688; a post-fix passing CI run has not yet been verified.
- Payload publish handler and Godot client files exist, but their end-to-end behavior remains unverified. Official Nakama Godot SDK documentation states support for Godot 4.0+: https://github.com/heroiclabs/nakama-godot; that compatibility statement does not prove the pinned SDK copy imports or runs in this project.

### Proof status boundary

Implemented in repository: compose topology, pinned container/runtime dependencies, content compiler and its test command, Nakama RPC module, Payload collection/publish endpoint, Godot project/autoload and a minimal UI flow.

Not yet verified: successful current CI compile, Nakama container boot, CMS migration/admin setup, CMS-to-Nakama publication, Godot editor import and network session, full client loop, storage concurrency guarantees, restart persistence, and security negative cases. Content schema entries for recipes/quests/enemies are data definitions only; they do not count as playable crafting, quest, or combat implementations.

### Architectural test that remains decisive

The Nakama decision must be based on whether its supported storage and runtime APIs can enforce the game's actual invariants under concurrent/retried commands. Versioned storage writes are not automatically proof of an atomic multi-object transaction. The proof must demonstrate the same command under concurrent delivery, receipt uniqueness, player inventory mutation and world-node depletion consistency, then repeat after process restart. If that invariant cannot be achieved cleanly with Nakama's supported model, record the workaround cost and reconsider the platform before any migration.

This experiment does not authorize production adoption or replace the verified legacy/core baseline. No merge to main.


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

**This decision supersedes the earlier CockroachDB-only recommendation and the historical Cockroach listener experiments recorded above.**

The stack proof is being changed from two database servers to **one PostgreSQL 17.12 server**. This is not a decision to put every service into one shared schema: Nakama receives its own `nakama` database and dedicated `nakama` login role; Payload receives its own `payload` database and dedicated `payload` login role. They share the PostgreSQL server process, backup/monitoring endpoint and operational lifecycle while retaining separate database ownership and migrations.

Evidence review: Heroic Labs staff explicitly confirmed PostgreSQL is officially supported by Nakama (forum clarification dated 2025-01-22), and the current Heroic Cloud architecture describes PostgreSQL as the game-data database. Some installation/configuration pages still retain CockroachDB-centric wording, so the experiment must validate the exact pinned Nakama 3.43.0 image with PostgreSQL 17 rather than treating a documentation statement as sufficient. Payload's official PostgreSQL adapter uses Drizzle and node-postgres.

Implementation on this branch replaces the CockroachDB and separate Payload PostgreSQL containers with one `postgres:17.12-alpine` service. A first-initialization script creates the two service roles and databases; Nakama migrations run against `nakama`, Payload uses `payload`. No database port is published to the host by default. CI now waits for both databases on that one server before starting Nakama and Payload.

Acceptance gates added/retained: PostgreSQL container health; both role/database readiness checks; Nakama migration and health; Payload startup; CMS publication into Nakama; Godot import and runtime; gameplay scenario; CMS-offline and Nakama-restart persistence. **Automated integration proof PASSED** in [GitHub Actions run 51045086101](https://github.com/PandaGarry/IDLE-V2/actions/runs/51045086101) on 2026-12-22. The exact pinned stack—one PostgreSQL 17.12 server with separate `nakama`/`payload` databases and roles, Nakama 3.43.0, Payload 4.0.0-beta.15, Godot 4.8 stable and Nakama Godot SDK 3.4.0—passed Compose validation, migrations, health, Payload admin startup, Godot import, actual SDK auth/RPC, full gameplay, two-player shared-world concurrency, CMS-offline operation and Nakama restart persistence. This validates the shared PostgreSQL topology and the bounded proof only; it does not certify production, load/HA, visual desktop UX, reconnect or real-time presence/chat. The first local Windows desktop run remains required before an adoption decision. If PostgreSQL 17 exposes a pinned-version Nakama incompatibility, record the exact failure and test a supported PostgreSQL version before reverting to CockroachDB.


### PostgreSQL single-server integration checkpoint — run #152 (2026-12-22)

Workflow run `50914816904` has passed: Compose validation, Nakama TypeScript compilation, pinned Nakama image build, PostgreSQL container startup, SQL-level readiness checks against both `nakama` and `payload` databases under their dedicated roles, and Nakama service startup/migration command. The Nakama health endpoint check is still in progress in the latest snapshot. This is the first runtime evidence that one PostgreSQL 17.12 server can host both service databases and that the pinned Nakama image can be launched against its dedicated PostgreSQL database. It is not yet evidence of completed Nakama health, Payload startup, Godot import, CMS publishing/gameplay or persistence after restart.


### Nakama on PostgreSQL — migration proof and startup correction (2026-12-22)

Run #152 `50914816904` reached the real Nakama startup on PostgreSQL 17.12. Nakama reported the database server version as PostgreSQL 17.12, successfully applied all 20 migrations, and a subsequent startup attempt reported zero pending migrations. The server then exited with the explicit configuration error `Name must be 1-16 characters` because the configured node name `idle-nakama-proof` exceeded Nakama's 16-character limit. This is not a PostgreSQL compatibility failure. The Compose node name is now shortened to `idle-proof` in commit `5b407a24b765691be49411e3fb48e21431d5e387`. Next CI must confirm Nakama health and continue to Payload/Godot/gameplay gates.
