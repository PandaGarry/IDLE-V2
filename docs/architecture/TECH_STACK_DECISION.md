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
