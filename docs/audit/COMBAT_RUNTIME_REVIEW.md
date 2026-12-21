# Combat 2.0 — runtime integration review

Дата: 2026-12-21. Источник: IDLE-Test PR #21 head a539c17db86058a49c8b053c99efac91574bdf73. Статический анализ domain/combat/combatModel.ts, combatModel.test.ts и store/combatStore.ts. Тесты не запускались.

## 1. Сильная сторона

combatModel.ts — заметный шаг вперёд относительно старого combat store:
- чистые функции для derived stats, attack resolution, PRD, intents, target selection, boss phases и risk forecast;
- RNG передаётся параметром в ключевые resolver functions;
- отдельные типы для fighter stats, target snapshot, intent, tactic, PRD state;
- модель не зависит от React/Zustand;
- тесты покрывают базовую арифметику, mitigation/pierce, PRD growth, target priority, risk forecast и boss phase thresholds.

Это ядро стоит сохранить как design/algorithm reference и развивать в отдельном domain package.

## 2. Runtime coupling

combatStore.ts около 50 KB и импортирует напрямую:
- Zustand;
- playerStore, characterStore, inventoryStore, notificationsStore, authStore;
- adminConfigStore;
- heroPersist;
- catalog, formulas, attribute domain.

Store одновременно:
- владеет combat state;
- управляет временем и таймерами;
- рассчитывает боевые действия;
- расходует еду и энергию;
- начисляет XP и валюту;
- выдаёт предметы;
- обновляет характеристики и сейв;
- формирует UI log/report/notifications.

Это удобно для быстрого MVP, но делает store application service + domain engine + persistence adapter одновременно. Для масштабной игры это нужно разделить.

Рекомендуемые слои:
1. combat-domain: чистые resolver functions, immutable state transition, injected RNG/clock.
2. game-application: команды StartEncounter / AdvanceCombat / UseTactic / ConsumeFood / FinishEncounter.
3. ports: InventoryPort, ProgressionPort, WalletPort, SavePort, Clock, RandomSource.
4. adapters: Zustand/IndexedDB/cloud implementation.
5. UI: подписывается на read models, не владеет правилами.

## 3. Риски и вопросы

- В combatStore Date.now(), Math.random() и глобальные stores используются непосредственно. Для воспроизводимого replay и детерминированных тестов нужно инъецировать Clock/RNG.
- Модель описывает multi-target packs, но store всё ещё содержит legacy поля currentMonster, activeMonsterId, playerAttackTimer и enemyAttackTimer рядом с новым enemies[] и per-enemy timers. Нужно проверить, являются ли эти поля compatibility projection или двумя конкурирующими источниками истины.
- Есть playerHp/playerMaxHp/enemyHp/enemyMaxHp рядом с массивом enemies[]. Нужно определить, не дублируют ли scalar HP поля состояние первого/текущего противника.
- Loot, XP и GP применяются в store напрямую. Нужна идемпотентная reward transaction, чтобы stop/reset/reload не мог повторно выдать награду.
- Сбор вызывает startCombat по encounter. Нужен единый state transition, который атомарно приостанавливает profession action, создаёт encounter и сохраняет resume context.
- Offline progression не использует ту же боевую модель. Нужен ограниченный simulator с time budget и threat policy, а не попытка запустить UI store на много часов.
- Risk forecast — эвристика, не доказательство безопасного idle. В UI нужно показывать как прогноз/оценку, а не гарантию выживания.

## 4. Что покрывают текущие тесты

combatModel.test.ts содержит проверки:
- целостности monster catalog: ID, описания, иконки, abilities, intents, drops, area links;
- отсутствия зависимости monster behavior от ID heuristics;
- derived hero/enemy stats;
- armor mitigation и armor penetration;
- PRD effective chance;
- target priorities;
- risk forecast;
- boss phase thresholds/modifiers.

Не обнаружено достаточного покрытия:
- полного deterministic combat replay;
- последовательности нескольких атак/телеграфов;
- multi-enemy kill ordering и spawn lifecycle;
- смерти героя в середине волны;
- исчерпания энергии и auto-eat;
- смены тактики во время активного телеграфа;
- перехода combat ↔ foraging;
- reward idempotency и save/reload recovery;
- больших deltaMs, tab suspension и clock drift;
- property/fuzz tests на NaN, Infinity, отрицательные значения и RNG boundaries.

## 5. Рекомендация

REUSE: pure combat model functions and type concepts.

REWRITE: combatStore orchestration into application commands and immutable simulation state; inject RNG/clock; create reward transaction boundary.

INVESTIGATE: whether legacy scalar combat fields are compatibility-only; exact encounter resume behavior; intended PRD probability distribution; safe idle forecast calibration.

ARCHIVE: duplicated legacy single-enemy combat flow only after confirming no UI/save compatibility depends on it.

## 6. Acceptance gates before adoption

- seeded deterministic replay yields identical event sequence;
- property tests cover combat invariants and numeric boundaries;
- integration test: foraging encounter → combat → rewards → resumed foraging;
- reward application is idempotent across reload/retry;
- save/reload during combat is defined and tested;
- combat simulation is independent from React and storage;
- finite performance benchmark for large packs and long combat logs.

Статус: статический аудит завершён для этих трёх файлов; runtime verification остаётся открытым.