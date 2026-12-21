# IDLE-V2 — дорожная карта разработки

Дата обновления: 2026-12-21  
Рабочая ветка: audit/source-repositories  
Основной игровой дизайн: docs/GAME_DESIGN_BIBLE.md

## Текущая стадия

**Переход от исследования исходников к проектированию и реализации вертикального среза.**

Game Design Bible 0.1 создана. Старые репозитории остаются read-only. Работа ведётся в отдельном IDLE-V2. PR #1 остаётся Draft; main не изменён и не объединяется без отдельного решения владельца.

## Принципы работы

- Не проводить бесконечные аудиты и повторные проверки без конкретной причины.
- Не создавать отдельный документ на каждую идею. Основные живые документы: Game Design Bible, Technical Architecture, Development Roadmap.
- Использовать прежние проекты как базу решений; переносить конкретные системы по мере реализации, а не копировать приложения целиком.
- Для каждой системы: концепция → краткий контракт → реализация → целевые тесты → фиксация результата.
- APPROVED не означает IMPLEMENTED или VERIFIED.
- Не заявлять о runtime-тестах, которые не запускались на текущем commit в исполняемой среде.
- Исходные репозитории не изменять; main не менять; destructive migrations и операции с данными — только по отдельному разрешению.
- Не блокировать разработку вопросами, которые можно решить при реализации конкретной системы.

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
