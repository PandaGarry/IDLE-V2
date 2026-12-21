# CMS decision — IDLE-RPG

Дата: 2026-12-21  
Статус: ARCHITECTURAL DECISION / RUNTIME ACCEPTANCE PENDING

## Решение

**Основной выбор для проекта: Payload CMS 3.x stable + PostgreSQL.**  
**Payload 4 beta:** отдельный экспериментальный трек; не использовать для production.  
**Strapi 5 Community:** резервный вариант, если POC выявит блокирующие ограничения Payload 3 или эксплуатационные преимущества Strapi.

Это решение определяет целевую CMS-архитектуру и направление POC. Оно не означает, что CMS уже установлена, прошла runtime/security тесты или подключена к игре.

## Почему Payload 3

1. **Code-first TypeScript модель.** Коллекции, поля, relations, hooks и access control описываются рядом с кодом и проверяются компилятором. Для игрового контента со стабильными ID, сложными связями и собственными правилами публикации это важнее, чем возможность произвольно создавать схемы из production UI.
2. **Расширяемость в нужной точке.** Custom validation, hooks и Local API позволяют построить fail-closed pipeline: validate graph → canonicalize → build immutable bundle → hash → publish. При этом сама игровая логика остаётся в независимых пакетах.
3. **Versions/drafts.** Есть история документов, восстановление, draft preview и разделение черновика/публикации. Важно: publishing workflow всё равно нужно формализовать отдельной сборкой bundle, а не считать CMS document status достаточной гарантией корректности игрового контента.
4. **PostgreSQL.** Поддерживается официальный адаптер на Drizzle/node-postgres; миграции можно контролировать и воспроизводить.
5. **Экосистема и стоимость освоения.** Владелец уже знаком с Payload. Это снижает риск ошибок в долгосрочной поддержке, но не является единственным основанием выбора.
6. **Headless runtime.** CMS API/Local API не должны быть runtime-зависимостью клиента. Payload используется как отдельный authoring/publishing service; игра получает только опубликованные статические bundles.

## Почему не Payload 4 beta сейчас

На дату решения последняя проверенная версия — 4.0.0-beta.15 от 2026-12-16. Это pre-release major с активными изменениями и критическими security fixes в release notes. Для фундаментальной CMS, от которой зависит редакторский процесс и контентный pipeline, beta создаёт ненужный риск. После выхода stable 4.x проведём upgrade spike и сравним migration cost; до этого Payload 3.x остаётся production baseline.

## Почему Strapi 5 не основной выбор

Strapi 5 — полноценный стабильный кандидат, отдельный Node service и зрелый Content Manager. Он особенно привлекателен, если нужен визуальный редактор структуры данных и более независимая от Next.js архитектура. Однако Content-Type Builder доступен только в development, а production schema changes всё равно требуют code/deployment workflow. Для нашего сложного графа игровых сущностей, строгих TypeScript contracts и custom bundle compiler его главный визуальный плюс не перевешивает более прямую code-first интеграцию Payload. Strapi остаётся честным контрольным POC, а не отвергнутым продуктом.

## Целевая схема

`Payload Admin → PostgreSQL → validation/compiler → immutable JSON bundle + manifest → static hosting/API/CDN → game client`

- Payload хранит авторские сущности, связи, черновики и историю.
- Независимый `game-content` package владеет runtime content schema, stable IDs, canonical JSON и валидаторами.
- Compiler читает только опубликованный snapshot, проверяет весь граф, локализации и asset references, сортирует записи детерминированно и вычисляет SHA-256.
- Любая ошибка блокирует публикацию.
- Bundle имеет `contentVersion`, `schemaVersion`, `contentHash`, changelog и build metadata.
- Клиент загружает/кэширует bundle и продолжает работать без CMS.
- Rollback — смена активного bundle pointer на предыдущий immutable artifact; не переписывание истории и не изменение player saves.

## Границы безопасности

CMS не владеет:
- player accounts, character ownership и player saves;
- инвентарными/валютными транзакциями;
- боевым tick, RNG, combat AI и offline simulation;
- executable formulas, произвольным JavaScript или eval;
- клиентскими секретами и privileged game API.

CMS admin — только доверенная авторская поверхность. Публичный game delivery endpoint отдаёт только опубликованные bundles и не предоставляет admin API.

## Обязательные условия до production

- [ ] Чистая установка закреплённой версии Payload 3.x и PostgreSQL в Codespaces/CI.
- [ ] CMS-01..18 из `CMS_POC_PLAN.md` пройдены или каждое исключение формально принято.
- [ ] Проверены RBAC server-side, draft isolation, version restore и upload restrictions.
- [ ] Invalid fixtures гарантированно блокируют publish.
- [ ] Повторная сборка одинакового контента даёт тот же canonical hash.
- [ ] Bundle успешно загружается при выключенной CMS.
- [ ] Rollback восстанавливает предыдущий bundle без изменения сейвов.
- [ ] Backup/restore и upgrade rehearsal документированы.
- [ ] Security review зависимостей и конфигурации завершён.

Если Payload 3 не проходит hard gates, сравниваем фактические результаты Strapi 5 POC и выбираем по evidence, не по предпочтениям.

## Runtime status

Статическая проверка официальной документации и release notes выполнена. Реальная установка и CMS-01..18 пока **BLOCKED**: в текущей сессии нет подключённой терминальной/Codespaces среды. Нельзя маркировать CMS как tested/verified до запуска. Нужен один воспроизводимый POC-run, а не серия бесконечных smoke tests.

## Источники

- Payload releases: https://github.com/payloadcms/payload/releases
- Payload collections: https://payloadcms.com/docs/configuration/collections
- Payload hooks: https://payloadcms.com/docs/hooks/collections
- Payload drafts and versions: https://payloadcms.com/docs/versions/drafts
- Payload PostgreSQL: https://payloadcms.com/docs/database/postgres
- Payload config: https://payloadcms.com/docs/configuration/overview
- Strapi 5 models and lifecycle hooks: https://docs.strapi.io/cms/backend-customization/models
- Strapi Content-Type Builder: https://docs.strapi.io/cms/features/content-type-builder
