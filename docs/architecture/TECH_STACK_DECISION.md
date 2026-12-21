# Технологический стек IDLE-V2

Статус: предварительно выбран, окончательно утверждается после полного аудита и прототипа. Дата: 2026-12-21.

## Решение

Берём IDLE-Test / Aethelia как главный источник зрелых игровых систем и контента, но не переносим приложение монолитом. Создаём модульную архитектуру в новом репозитории, перенося только проверенные доменные модули и ресурсы. IDLE-RPG-V2 сохраняем как исторический reference для идей и отдельных алгоритмов.

| Слой | Выбор | Обоснование |
|---|---|---|
| Язык | TypeScript, strict | Контракты сложных игровых данных и сохранений |
| UI | React | Сложный интерфейс, каталоги, инвентарь, окна и настройки |
| Сборка | Vite | Быстрый dev loop и production build |
| Workspace | pnpm | Разделение приложений и пакетов |
| Game domain | Чистый TypeScript | Детерминированность и независимость от UI |
| UI state | Zustand 5, ограниченно | Только UI state и orchestration, не игровые правила |
| Local persistence | IndexedDB через Dexie | Большие локальные сейвы и кэш |
| Runtime validation | Zod или эквивалент | Проверка импортов, сейвов и внешних payload |
| Unit/integration | Vitest | Формулы, домен, миграции и адаптеры |
| E2E | Playwright | Пользовательские сценарии, responsive и визуальные проверки |
| Quality | ESLint, Prettier, TypeScript checks | Единые правила и блокирующие проверки |
| CI | GitHub Actions | Проверка каждого PR |
| 2D renderer | Не вводить заранее; оценить PixiJS при подтверждённой потребности | Игра прежде всего системная idle RPG, а не realtime action engine |
| Cloud | Адаптер за интерфейсом; Supabase — кандидат | Локальный игровой домен не должен зависеть от сети |

Точные версии закрепим при создании исполняемого каркаса на актуальных стабильных релизах. Не фиксируем номера версий по памяти.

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
