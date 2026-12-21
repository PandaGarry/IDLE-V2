# Оценка CMS для IDLE-RPG

Дата: 2026-12-21. Статус: сравнительное исследование; окончательный выбор только после одинакового POC.

## Краткий вывод

CMS нужна как content authoring studio и редактор игрового мира, но не как runtime игры и не как источник данных для каждого игрового тика.

**Основные кандидаты: Payload 4 и Strapi 5.** С учётом опыта владельца Payload — первый кандидат для POC, но важная оговорка: на 2026-12-21 Payload 4 находится в beta/pre-release (последняя проверенная beta — 4.0.0-beta.15 от 16 декабря), а стабильная линия — Payload 3.x. Поэтому нельзя объявлять Payload 4 production-ready только из-за личного предпочтения. Для production baseline следует сравнивать Strapi 5 stable и Payload 3 stable; Payload 4 beta — отдельный экспериментальный трек, если нужны его новые возможности.

Strapi 5 — зрелая стабильная альтернатива с отдельным Node-сервисом и MIT Community Edition. Directus остаётся резервным кандидатом, но его MSCL и условия Open Innovation Grant требуют отдельной лицензионной проверки.

## 1. Что нужно от CMS

Контент: континенты, регионы, локации, расы, NPC, фракции, диалоги, квесты, монстры, боссы, способности, предметы, экипировка, ресурсы, профессии, таблицы добычи, рецепты, балансные таблицы, медиа, локализации, события.

Обязательные возможности:
1. Типизированные поля, связи и enum.
2. Черновики, версии, публикация и история изменений.
3. Роли редактор / дизайнер / администратор.
4. Валидация ссылок и игровых правил.
5. Импорт/экспорт и резервное копирование.
6. API для preview и build pipeline.
7. Работа с каталогами и медиа.
8. Self-hosted и предсказуемая лицензия.
9. Экспорт независимого versioned bundle.
10. CMS не может менять сохранения игроков или игровые транзакции.

## 2. Сравнение кандидатов

| Критерий | Payload 3 stable | Payload 4 beta | Strapi 5 stable | Directus |
|---|---|---|---|---|
| Подход | TypeScript CMS + Next.js | Новая major-линия Payload | Headless CMS / Node | Data platform / Studio |
| Admin UI | Есть | Переработанная админка | Есть | Есть |
| API | REST, Local API, GraphQL | API с major breaking changes | REST, GraphQL | REST, GraphQL, SDK |
| TypeScript | Очень сильная типизация | Сильная типизация | TypeScript | TypeScript |
| PostgreSQL | Да | Да | Да | Да |
| Self-host | Да | Да | Да | Да |
| Лицензия | MIT | MIT-линия, проверить beta terms | Community MIT | MSCL, grant/paid |
| Стабильность на дату аудита | Stable 3.x | **Pre-release beta** | Stable 5.x | Зависит от выбранной лицензии |
| Архитектурная цена | Next.js admin/backend | Next.js + beta migration risk | Отдельный Node service | Отдельный backend |

### Payload 4

Преимущества, важные для проекта:
- TypeScript-first collections/globals and schema-as-code.
- Local API, hooks, access control, versions/drafts.
- Новая Admin UI, content branching, file upload improvements, hierarchy/tags/grid features по beta release notes.
- Знакомство владельца с Payload снижает стоимость освоения и поддержки.

Риски:
- На дату проверки Payload 4 — beta, а не stable. Beta release notes содержат breaking changes и критические security fixes; перед POC нужно закрепить точную beta версию и проверить миграционный guide.
- Не переносить beta API в production без повторной проверки стабильного релиза, security advisories и migration path.
- Payload admin/HTTP architecture исторически связана с Next.js App Router; нужно подтвердить актуальные варианты deployment для выбранной версии.
- CMS collections не должны становиться игровыми domain contracts.

### Payload 3 stable

Стабильный fallback для Payload, если нужен production baseline до выхода Payload 4. Сохраняет TS-first подход, Local API, access control и versions/drafts, но POC должен учитывать, что миграция 3 → 4 — отдельная будущая работа.

### Strapi 5

Преимущества:
- Отдельный сервер, не требует мигрировать игровой frontend с Vite на Next.js.
- Community Edition MIT и self-host.
- Content-Type Builder, Content Manager, media library; REST/GraphQL, RBAC, components, dynamic zones, i18n.
- Собственные controllers/services подходят для публикации игровых пакетов.

Ограничения:
- Content-Type Builder используется для development; production authoring идёт через Content Manager.
- Некоторые расширенные release/review workflows относятся к платным функциям.
- Runtime TS-типы нужно генерировать/сверять с контрактами проекта.
- Нужно проверить версию Node.js и БД по текущей матрице требований Strapi.

### Directus

Преимущества: визуальный Studio, SQL-first модель, API, permissions и flows; хорош для каталогов и медиа.

Ограничение: MSCL не равна MIT/Apache; бесплатный core и Open Innovation Grant имеют условия. Не выбирать без проверки лицензии на конкретный способ использования.

## 3. Архитектура публикации

Payload/Strapi Admin → CMS DB → Content validation/build → versioned JSON bundles → Game API/CDN → Game client

- Draft: редактор изменяет сущности.
- Validate: проверяются ссылки, формулы-параметры, локализации, asset paths, loot weights, рецепты и диапазоны.
- Preview: staging-сборка контента.
- Publish: неизменяемый bundle с contentVersion, schemaVersion, hash и changelog.
- Runtime: игра загружает bundle, кэширует и использует локально. Боевой tick не вызывает CMS API.
- Rollback: переключение на предыдущий bundle.
- Saves хранят player state и ссылки на content/schema versions, а не копию изменяемого CMS каталога.

## 4. Что не отдавать CMS

Не хранить в CMS как исполняемый код:
- combat formulas и произвольный JavaScript;
- проверки покупок и валюты;
- save migrations;
- inventory transaction engine;
- tick scheduler / offline simulator;
- авторизацию и ownership игрока;
- RNG logic и anti-cheat rules.

CMS хранит декларативные данные и ограниченные параметры. Формулы реализуются в проверяемом TypeScript domain package.

## 5. Одинаковый POC для Payload и Strapi

Один вертикальный срез:
- 1 регион, 2 локации;
- 3 моба, 8 предметов;
- 1 таблица дропа;
- 1 NPC, 1 диалог, 1 короткий квест;
- 1 asset gallery;
- draft → validate → staging preview → publish → export JSON → game client load → rollback.

Критерии приёмки:
1. Типы и связи проверяются автоматически.
2. Неизвестные item/monster/location IDs блокируют публикацию.
3. Некорректные loot weights и диапазоны блокируют публикацию.
4. Duplicate IDs, отсутствующие локализации и asset refs блокируют публикацию.
5. Bundle работает офлайн без CMS.
6. Rollback возвращает предыдущую версию bundle.
7. Редактор не может менять runtime code или player saves.
8. Экспорт без потери данных и без зависимости клиента от vendor SDK.
9. Проверены локальный запуск, CI, backup/restore и обновление схемы.
10. Сравнены скорость повседневного редактирования, качество UI, DX, сложность кастомной валидации и стоимость эксплуатации.

**Решение после POC:** Payload 4 может победить по UX/DX, но production adoption только после stable release и security review. До тех пор Payload 3 stable или Strapi 5 stable — допустимые production candidates. Никакую CMS пока не добавлять в production dependencies.

## 6. Источники

- Payload releases: https://github.com/payloadcms/payload/releases
- Payload v4 beta release: https://github.com/payloadcms/payload/releases/tag/v4.0.0-beta.15
- Payload v4 beta docs: https://payloadcms.com/docs/beta/getting-started/what-is-payload
- Payload concepts: https://payloadcms.com/docs/getting-started/concepts
- Strapi releases: https://github.com/strapi/strapi/releases
- Strapi 5 migration/version guide: https://docs.strapi.io/cms/migration/v4-to-v5/introduction-and-faq
- Strapi admin: https://docs.strapi.io/cms/getting-started/setting-up-admin-panel
- Strapi Community: https://strapi.io/hosting
- Directus overview: https://directus.com/docs/getting-started/overview
- Directus licensing: https://directus.com/pricing?hosting=self-hosted

## Статус

Payload — preferred POC candidate due to owner familiarity, not yet approved production dependency. Strapi 5 — equal POC competitor. Payload 4 beta must remain explicitly experimental until stable release.

## 8. Следующий этап: воспроизводимый POC
План тестов и одинаковая модель данных вынесены в docs/testing/CMS_POC_PLAN.md (CMS-01..18). Сравнивать Payload 4 beta, Payload 3 stable и Strapi 5 stable на одинаковом наборе сущностей и invalid fixtures. На 2026-12-21 Payload 4 latest checked pre-release is 4.0.0-beta.15 (16 Dec); Strapi latest checked stable is 5.67.0 (16 Dec). Payload 3 latest checked stable is 3.97.0 (16 Dec). Release versions are point-in-time facts and must be refreshed before installing. Sources: official Payload releases https://github.com/payloadcms/payload/releases, Strapi releases https://github.com/strapi/strapi/releases.
