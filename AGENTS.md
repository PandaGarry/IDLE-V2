# AGENTS.md — рабочий кодекс IDLE-V2

Обязательная точка входа для любого агента и разработчика.

## Границы и безопасность
- Рабочий репозиторий: PandaGarry/IDLE-V2. Источники аудита: PandarryGarry/IDLE-Test и PandarryGarry/IDLE-RPG-V2.
- Исходные репозитории read-only: не менять файлы, ветки, PR, issues или настройки.
- Не смешивать IDLE-RPG с Food-Tech и другими проектами.
- Работать в feature/audit ветках через PR; main не менять напрямую.
- Merge, force-push, переписывание истории, удаление веток/PR — только по прямому разрешению владельца.
- Не выполнять destructive migrations, удаление данных или изменения production DB/Supabase/RLS без отдельного разрешения.
- Не запрашивать и не выводить секреты, токены, пароли и приватные ключи.

## Начало каждой сессии
1. Прочитать AGENTS.md.
2. Прочитать docs/ROADMAP.md и docs/audit/README.md.
3. Прочитать профильный аудит и архитектурные решения.
4. Проверить актуальные branch, HEAD, PR и diff; не полагаться на SHA из старого чата.
5. При исторических вопросах прочитать handoff/DEVLOG/ROADMAP исходного репозитория.
6. Определить конкретные результаты сессии и не повторять закрытые проверки без причины.
При конфликте документов выяснить актуальный источник, зафиксировать конфликт и обновить документы.

## Архитектура
- Сначала доменная модель и инварианты, затем UI и инфраструктура.
- Domain packages — чистый TypeScript без React, Zustand, browser APIs, CMS SDK и прямых сетевых вызовов.
- Время, RNG, persistence, telemetry и внешние эффекты — через явные порты/адаптеры.
- RNG injected/seeded для воспроизводимых симуляций.
- Application layer координирует use cases/commands; UI не связывает подсистемы напрямую.
- Zustand — UI/application adapter, не владелец игровых правил.
- Сейвы — недоверенный ввод: schema validation, normalization, migrations, backup/rollback.
- Offline progression ограничен, детерминирован и идемпотентен при начислении наград.
- CMS — authoring/publishing; runtime использует immutable validated bundles и не обращается к CMS на каждом тике.
- Начинать с модульного монолита; не добавлять зависимости/абстракции без конкретной необходимости.

## Перенос старых систем
Для каждой системы/файла фиксировать решение: REUSE (повторное использование), ADAPT (сохранить идею, изменить реализацию), REWRITE, ARCHIVE, REJECT или INVESTIGATE. Указывать source repo + commit/PR + path, аргументы, зависимости, риски и тесты. Не переносить целый store только потому, что он работал раньше.

## Тестовая дисциплина
Уровни: unit; property/invariant; integration; deterministic simulation; E2E/browser; regression/performance.
- Сначала acceptance criteria и тест-сценарии, затем реализация.
- Проверять границы, невалидный ввод, повторные вызовы, reload, ошибки и восстановление.
- Для RNG — seeded generator; не зависеть от Math.random().
- Проверять идемпотентность наград, покупок и inventory operations.
- Каждый исправленный баг получает regression test.
- Не запускать бесконечные прогоны: один целевой запуск, анализ, исправление, повтор затронутого набора и финальный gate.
- Не объявлять тест успешным, если он не запускался на текущем commit в исполняемой среде.
- Разделять static review, upstream author claims, local runs, CI и ручную QA.
- Фиксировать команды, версии окружения, commit SHA, результат и ограничения.

Минимальные PR gates: lint/format (если настроены), typecheck, unit/integration, production build, content/schema validation, критические E2E затронутого пути, diff/secret review. Если среды нет — подготовить команды и явно отметить, что запуск ожидает Codespaces/CI.

## Документация — обязательный результат
Любое изменение поведения, архитектуры, контента, баланса, схемы, CMS или тестов сопровождается документацией в том же PR.
- docs/ROADMAP.md — статус, зависимости, следующий проверяемый результат.
- docs/audit/ — факты, проблемы, доказательства, reuse/rewrite и тестовый статус.
- docs/architecture/ — решения/ADR, варианты и последствия.
- docs/lore/ — канон, draft, legacy и вопросы.
- docs/content/ — схемы, IDs, локализация, publishing/validation.
- docs/testing/ — acceptance suites и результаты.
- docs/assets/ — manifest и визуальная приёмка.
- Обновлять README-индексы, PR body и handoff при необходимости.

Шаблон аудита: scope; точный source ref; просмотренные материалы; подтверждённое поведение; проблемы/долг; reuse/rewrite; риски/unknowns; необходимые тесты; статус NOT STARTED / STATIC REVIEW / TESTS WRITTEN / TESTS RUN / VERIFIED / BLOCKED; дата и commit. Static review не означает VERIFIED.

## Lore
- Агент не переводит придуманный факт в CANON самостоятельно.
- Статусы: CANON, DRAFT, LEGACY, DEPRECATED, OPEN QUESTION.
- Для каждого факта — точный source path/line или решение владельца с датой.
- Не выводить культуру, историю и политику расы из названия/бонуса.
- Не превращать названия мобов/предметов/регионов в мировую историю без подтверждения.
- Сначала собрать источники и карту пробелов, затем DRAFT предложения, затем утверждение владельцем.
- Использовать стабильные IDs, локализованные labels, glossary, временную шкалу и связи.
- Новый текст должен иметь narrative purpose, gameplay purpose, tone, localization notes и ссылки на канон.

## CMS и контент
- Payload и Strapi сравнивать на одинаковом POC.
- Payload 4 на дату аудита — beta/pre-release; не production-stable до подтверждённого stable release. Payload 3 — stable baseline.
- CMS не исполняет game logic, combat formulas, RNG, save migrations, inventory transactions, auth/ownership, tick/offline simulation.
- Pipeline: draft → validate → staging preview → immutable bundle → hash/version/changelog → rollback.
- Duplicate IDs, broken refs, invalid weights/ranges, missing localization/assets блокируют publish.
- Клиент работает с bundle без доступности CMS. POC не использует production DB и реальные пользовательские данные.

## Ассеты и лицензии
- Не генерировать замену, если задача — аудит существующих ресурсов.
- Не переносить _rejected, временные mockups, sandbox previews и неизвестные бинарники в runtime.
- Различать PNG masters и WebP runtime; сверять размеры, визуальные дубликаты, повреждения и refs из кода.
- Manifest: stable ID/path, family, dimensions, format, role, approval, provenance/license, usage refs.
- Неизвестная лицензия = UNKNOWN; не утверждать право на перенос.

## Git и PR
- Тематические небольшие commits; не смешивать аудит, CMS POC и игровые реализации в один гигантский commit.
- Перед update перечитать файл и актуальный SHA.
- Записи в одну ветку выполнять последовательно: параллельные GitHub contents writes могут потерять commit при гонке.
- PR описывает scope, решения, фактические тесты, ограничения и риски.
- Не закрывать review threads и не объединять PR автоматически.

## Работа с владельцем
- Русский язык, предметно, с аргументированной рекомендацией.
- Не переспрашивать то, что уже зафиксировано.
- Спрашивать только о действительно авторских/необратимых решениях: утверждение канона, production data, лицензия/платная услуга, merge, destructive actions.
- Не имитировать доступ к Codespaces/терминалу, если инструмента нет.
- Если нужен запуск владельцем — дать точные команды и ожидаемые артефакты, затем проверить закоммиченные результаты.

## Завершение сессии
Обновить: что сделано и где; точные commit/PR; реально выполненные проверки; что не проверено и почему; решения и открытые вопросы; риски; следующая задача; документы для handoff. Оставить репозиторий безопасным и не создавать видимость прогресса повторными аудитами.
