# Оценка CMS для IDLE-RPG

Дата: 2026-12-21. Статус: исследование официальной документации; выбор CMS предварительный до proof-of-concept.

## Краткий вывод

CMS имеет смысл использовать как контентную студию и редактор игрового мира, но не как runtime игры и не как источник данных для каждого игрового тика.

Предварительный фаворит — Strapi 5 Community как отдельный headless CMS сервис, с PostgreSQL и собственным game API/runtime. Payload CMS — сильная альтернатива, если мы готовы сделать Next.js частью backend/admin приложения. Directus — отличный визуальный data studio, но его MSCL license и Open Innovation Grant требуют проверки условий и ежегодного renewal.

## 1. Что нужно от CMS

Контент: континенты, регионы, локации, расы, NPC, фракции, диалоги, квесты, монстры, боссы, способности, предметы, экипировка, ресурсы, профессии, таблицы добычи, рецепты, балансные таблицы, медиа, локализации, события.

Обязательные возможности:
1. Типизированные поля, связи и enum.
2. Черновики, публикация и история изменений.
3. Роли редактор / дизайнер / администратор.
4. Валидация связей и игровых правил.
5. Импорт/экспорт и резервное копирование.
6. API для preview и build pipeline.
7. Работа с каталогами и медиа.
8. Self-hosted и предсказуемая лицензия.
9. Экспорт независимого versioned bundle.
10. CMS не может менять сохранения игроков или игровые транзакции.

## 2. Сравнение

| Критерий | Strapi 5 | Payload 3 | Directus |
|---|---|---|---|
| Подход | Headless CMS / Node | TypeScript CMS + Next.js | Data platform / Studio |
| Admin UI | Есть | Есть, React/Next | Есть |
| API | REST, GraphQL | REST, Local API, GraphQL | REST, GraphQL, SDK |
| TypeScript | Да | Очень сильная типизация | Да |
| PostgreSQL | Да | Да | Да |
| Self-host | Да | Да | Да |
| Лицензия | Community MIT | MIT | MSCL, grant/paid |
| Расширение | Controllers, services, plugins | Hooks, access control, custom admin | Extensions, Flows, permissions |
| Цена архитектурной связи | Отдельный сервис | Next.js app boundary | Отдельный backend |

### Strapi 5
Плюсы: отдельный сервер, не заставляет менять игровой frontend на Next.js; Community Edition MIT и self-host; Content-Type Builder, Content Manager, media library; REST/GraphQL, RBAC, components, dynamic zones, i18n; собственные controllers/services для публикации игровых пакетов.

Ограничения: Content-Type Builder предназначен для development; production authoring идёт через Content Manager; расширенные release/review workflows частично платные; runtime TS-типы нужно генерировать/сверять с контрактами проекта.

### Payload 3
Плюсы: MIT, self-host; TypeScript-first schema-as-code; drafts/versions, localization, granular access control; React/Next admin; Local API без HTTP overhead на сервере.

Ограничения: Admin Panel и HTTP layer завязаны на Next.js App Router. Сильный выбор, если Next.js уже является частью backend/admin архитектуры, но это избыточная связка для client-first Vite runtime. CMS collections всё равно нужно отделять от game domain contracts.

### Directus
Плюсы: визуальный Studio, SQL-first data model; REST/GraphQL, SDK, permissions, flows; удобно управлять связанными каталогами и медиа.

Лицензионное ограничение: Directus использует Monospace Sustainable Core License (MSCL), а не обычную MIT/Apache. Core tier бесплатен, Open Innovation Grant даёт полную лицензию подходящим небольшим организациям, но условия и ежегодное продление нужно проверить до production. Не выбирать по устаревшим материалам, где Directus называли MIT/open-source.

## 3. Рекомендуемая схема

Strapi — редактор и контентный источник, не участник каждого игрового действия.

Strapi Admin → PostgreSQL CMS DB → Content validation/build → versioned JSON bundles → Game API/CDN → Game client

- Draft: редактор изменяет сущности.
- Validate: проверяются ссылки, формулы, локализации, asset paths, loot weights, рецепты и диапазоны.
- Preview: staging сборка контента.
- Publish: неизменяемый bundle с contentVersion, schemaVersion, hash и changelog.
- Runtime: игра загружает bundle, кэширует и использует локально. Боевой tick не вызывает CMS API.
- Rollback: переключение на предыдущий bundle.
- Saves хранят player state и ссылки на content/schema versions, не копию изменяемого CMS каталога.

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

## 5. Proof-of-concept

Сделать один вертикальный срез:
- 1 регион, 2 локации;
- 3 моба, 8 предметов;
- 1 таблица дропа;
- 1 NPC, 1 диалог, 1 короткий квест;
- 1 asset gallery;
- draft → validate → publish → export JSON → game client load.

Критерии принятия:
- типы и связи проверяются автоматически;
- неизвестные item/monster/location IDs блокируют публикацию;
- некорректные loot weights блокируют публикацию;
- bundle работает офлайн без CMS;
- rollback работает;
- редактор не может менять runtime code или player saves;
- контент экспортируется без потери данных и vendor lock-in.

Если Strapi не проходит POC по UX, производительности или связям, сравнить с Payload. Directus оставить альтернативой после проверки лицензии.

## 6. Источники
- Payload Concepts: https://payloadcms.com/docs/getting-started/concepts
- Payload self-host/licensing: https://payloadcms.com/get-started
- Strapi 5 overview: https://docs.strapi.io/cms/intro
- Strapi admin: https://docs.strapi.io/cms/getting-started/setting-up-admin-panel
- Strapi Community license: https://strapi.io/hosting
- Directus overview: https://directus.com/docs/getting-started/overview
- Directus self-hosting/licensing: https://directus.com/docs/self-hosting/overview
- Directus licensing/pricing: https://directus.com/pricing?hosting=self-hosted

Решение: Strapi 5 — preferred candidate, not yet approved as production dependency.