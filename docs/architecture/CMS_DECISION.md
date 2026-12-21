# CMS decision — IDLE-RPG

Дата: 2026-12-21  
Статус: TARGET PLATFORM SELECTED / BETA RUNTIME ACCEPTANCE REQUIRED

## Окончательное стратегическое решение

**Стратегический target — Payload 4.** Целевая major-линия — 4.x; POC начинается на последней доступной beta. До окончательного принятия для проекта Payload 4 и Strapi 5 Community проходят одинаковый изолированный сравнительный POC с одной моделью, fixtures, acceptance matrix и export contract. Production publishing включается только после выбора кандидата, stable release и прохождения acceptance/security gates.

Мы не будем строить готовую систему на Payload 3, чтобы затем планово мигрировать её на 4. Проект находится на стадии архитектуры: сейчас стоимость эксперимента и возможной замены минимальна, а production-контента и накопленной истории миграций ещё нет. Поэтому правильнее проверить целевую платформу сейчас.

Последняя проверенная версия на 2026-12-21: Payload 4.0.0-beta.15 (16 Dec 2026). Последняя стабильная линия: Payload 3.97.0. Beta содержит новые возможности и изменения, но также критические security fixes. Beta допустима для изолированной лаборатории и разработки, но не объявляется production-ready.

## Почему выбираем 4.x

1. **Не строить заведомо временный фундамент.** Сейчас стоимость эксперимента и возможной замены минимальна; после создания редакторских процессов, uploads, контентных записей и миграций стоимость major upgrade будет выше.
2. **Новые возможности и направление платформы.** Payload 4 расширяет framework/runtime integrations и Local API/customization surface. Используем только функции, которые реально нужны нашему workflow.
3. **Сохранить независимость игры.** Payload 4 может работать в современном full-stack окружении, но CMS останется отдельным authoring service. Не внедряем Next.js/TanStack Start в игровой клиент ради CMS.
4. **Официальный upgrade path.** Есть migration guide 3→4 и codemod, но SQL schema/data migration требует специального порядка. Это аргумент выбрать 4 до накопления данных, а не доказательство нулевого риска.
5. **Greenfield risk window.** Сейчас можно безопасно отбросить POC и пересобрать его без потери production data. Используем это преимущество.

## Почему не Payload 3

Payload 3.97.0 — разумный вариант для системы, которую необходимо выпускать немедленно. IDLE-RPG не находится в такой ситуации. При многолетнем горизонте и отсутствии production CMS data создание v3 baseline с заранее ожидаемым переходом на v4 добавляет ненужную миграционную работу. Вернёмся к v3 только если Payload 4 провалит hard gates или beta/stable timeline станет неприемлемым.

## Почему Payload 4 остаётся target, а Strapi 5 — comparator

Payload 4 остаётся стратегическим target из-за заявленного направления платформы и архитектуры проекта, но это решение должно выдержать один и тот же практический POC. Strapi 5 Community проходит ту же модель, fixtures, CMS-01..18 gates и immutable export contract, чтобы сравнение было фактическим, а не основанным на предположениях. Directus не включаем в текущий POC без отдельного основания и проверки лицензии.

## Целевая архитектура

`Payload 4 Admin → PostgreSQL → independent content compiler → immutable JSON bundles + manifest → static hosting/API/CDN → game client`

- Payload хранит авторские сущности, связи, drafts, versions, editorial metadata и asset records.
- Независимый TypeScript package `game-content` владеет runtime schema, stable IDs, validation rules, canonical serialization и bundle compiler.
- Compiler получает только опубликованный snapshot, проверяет весь граф, локали, asset references, ranges, weights и cross-entity invariants.
- Любая ошибка блокирует публикацию.
- Bundle содержит `contentVersion`, `schemaVersion`, `contentHash`, changelog и provenance/build metadata.
- Повторная сборка одного контента обязана давать одинаковый hash; volatile timestamps исключаются из hash input.
- Клиент загружает и кэширует bundle; боевой tick никогда не обращается к CMS.
- Rollback переключает активный pointer на предыдущий immutable bundle; история не переписывается, player saves не мутируются.

## Границы CMS

CMS не владеет player accounts, character ownership, player saves, inventory/currency transactions, combat tick, RNG, AI, offline simulation, executable formulas, arbitrary JS/eval или anti-cheat.

Для динамического мира CMS публикует определения сущностей, сценарные шаблоны, события, тексты, условия-теги и допустимые параметры. Состояние живого мира, симуляция, выбор исходов и player actions принадлежат отдельному World Simulation/Backend domain. CMS не является realtime world server.

## POC — обязательные gates

Payload 4 beta POC изолирован от production DB, аккаунтов, сейвов и публичного runtime.

- [ ] CMS-01..18 из `CMS_POC_PLAN.md`.
- [ ] Чистая установка, reproducible lockfile, exact package versions, Node/pnpm/PostgreSQL versions.
- [ ] Проверка beta-specific breaking changes, upgrade path и release cadence.
- [ ] Server-side RBAC, draft isolation, version read/restore permissions.
- [ ] Upload security, MIME/size/dimension checks, approval state.
- [ ] Invalid fixtures блокируют publish.
- [ ] Stable IDs и relation graph сохраняются при edit/restore/export.
- [ ] Deterministic canonical bundle and SHA-256.
- [ ] Offline runtime consumption, immutable rollback.
- [ ] Backup/restore, migration rehearsal и security review.
- [ ] Зафиксированные known issues; beta admin не открывать публично без защищённого доступа.

**Release policy:** beta POC — допускается; internal authoring — после targeted security checks и ограниченного доступа; public production authoring/publishing — только stable Payload 4.x и прохождение hard gates. Если stable release задерживается, сохраняем готовый независимый compiler/contract и не создаём v3 миграционный долг автоматически.

## Источники

- Releases: https://github.com/payloadcms/payload/releases
- 3→4 Migration Guide: https://github.com/payloadcms/payload/blob/main/docs/migration-guide/v4.mdx
- Database adapters: https://payloadcms.com/docs/database/overview
- Installation requirements: https://payloadcms.com/docs/getting-started/installation
- Concepts / APIs: https://payloadcms.com/docs/getting-started/concepts
