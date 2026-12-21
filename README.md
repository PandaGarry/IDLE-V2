# IDLE-V2

Новая постоянная online/idle RPG в мире Этелии. Репозиторий — единственный долговременный источник истины проекта.

## Первый исполняемый proof: capability lifecycle

Текущий proof намеренно мал и проверяет архитектурный принцип, а не претендует на готовую игровую подсистему:

1. Typed capability registry регистрирует исполняемые возможности с ID, версией, доменом и interaction metadata.
2. Content compiler проверяет authored interactions против registry и выпускает immutable versioned bundle с детерминированным fingerprint.
3. Application surface обнаруживает только действия, допустимые для конкретного объекта.
4. Клиентская команда не выбирает исполняемую capability и не задаёт player ID: сервер выводит capability из опубликованного interaction, а actor поступает из authenticated context.
5. Capability вызывает owning domain; домен повторно проверяет состояние, версию мира и доступность ресурса.
6. Repository port атомарно фиксирует depletion общего узла, инвентарь конкретного игрока и idempotency receipt.

Две возможности подключены одним механизмом: `world.gather-wood` и `world.gather-berries`. Это позволяет проверить расширение без изменения Game Core.

## Структура proof

- `packages/game-core` — registry и execution contracts.
- `packages/game-content` — проверка и публикация immutable content bundle.
- `packages/world-domain` — правила ресурсов и порт репозитория.
- `apps/server` — application orchestration и authenticated interaction boundary.

## Запуск

Требуются Node.js 22.14+ и pnpm 10.26.1.

```sh
pnpm install
pnpm verify
```

## Границы текущего результата

- Persistence adapter пока in-memory. Контракт требует атомарного commit; PostgreSQL adapter ещё не реализован.
- Authenticated actor здесь передаётся application boundary как доверенный контекст; HTTP transport и реальная auth middleware ещё не подключены.
- Content fixture имитирует уже подготовленные CMS данные. Payload, authoring UI, публикация из CMS и runtime bundle delivery ещё не подключены.
- Это не spatial editor, не полноценная система сбора и не production game server.
- Scoped proof verified by GitHub Actions on commit `fbb27bc29baa34d3bbbb5f431914988504160f4c`: typecheck/build passed, 7 tests passed. PostgreSQL, HTTP/auth, Payload and browser UI remain unverified.

См. `docs/ROADMAP.md`, `docs/architecture/TECH_STACK_DECISION.md` и `docs/GAME_DESIGN_BIBLE.md`.
