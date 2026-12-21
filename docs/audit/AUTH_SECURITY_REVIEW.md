# Аудит Auth, Supabase и безопасности — Aethelia

Дата: 2026-12-21. Источники: IDLE-Test PR #21 head a539c17db86058a49c8b053c99efac91574bdf73. Статический review; реальная Supabase project configuration и API policies не проверялись.

## 1. Что сделано правильно

- Frontend использует только VITE_SUPABASE_URL и anon key; service_role в browser client не используется.
- Если Supabase не настроен, приложение не падает, а показывает контролируемое состояние.
- RLS включён на profiles и characters.
- profiles policies ограничивают select/insert/update своей строкой auth.uid() = id.
- characters policy ограничивает операции строками auth.uid() = user_id.
- Отдельный SQL patch Stage 4.1 защищает profiles.role и donate_currency от UPDATE через anon/authenticated.
- Есть CHECK constraints для роли и неотрицательной donate_currency.
- API calls имеют 12-секундный timeout; restoreSession ограничен 10 секундами.
- Есть отдельный QA mock; production build с VITE_QA_MOCK явно логирует предупреждение.

## 2. Найденные риски

### HIGH — free rename/avatar flags не защищены на сервере

SQL characters policy разрешает владельцу обновлять любые колонки своей строки. characterApi.updateCharacter принимает nickname, avatar_id, has_changed_nickname, has_changed_avatar. Нет server-side trigger/RPC, который запрещает игроку сбрасывать has_changed_nickname/has_changed_avatar или самостоятельно менять флаги.

Следствие: клиентский интерфейс может ограничивать бесплатную смену ника/аватара, но прямой API update владельца позволяет выставить флаги обратно в false. Если это платная/лимитированная механика, правило сейчас не защищено сервером.

Решение: отдельные RPC rename_character/change_avatar с проверкой прав/лимитов/валюты и транзакцией; убрать свободное изменение этих полей из generic updateCharacter. Не доверять клиентскому флагу.

### HIGH — создание нового героя сначала мягко удаляет старого

characterStore.createNewCharacter сначала вызывает softDeleteCharacter для всех живых персонажей, а только затем createCharacter. Если создание нового героя завершится ошибкой (сеть, конфликт ника, отказ БД), старый герой уже помечен удалённым.

Решение: атомарный серверный RPC/transaction, который создаёт нового героя и переключает/архивирует старого в одной транзакции; либо сначала создать нового, проверить успешность, затем архивировать старого с гарантированным rollback. Не удалять существующий прогресс до успешного создания.

### MEDIUM — индекс ника и RPC используют разные правила уникальности

RPC is_nickname_taken сравнивает lower(nickname) = lower(btrim(candidate)), то есть регистр игнорируется. Уникальный индекс characters_nickname_active_key создан по raw nickname, поэтому база допускает case variants, если проверка на клиенте обойдена или две регистрации гоняются параллельно.

Решение: unique partial index по lower(btrim(nickname)) WHERE NOT is_deleted; перед созданием индекса нормализовать существующие данные и обработать конфликты.

### MEDIUM — selected character update не атомарен

setSelectedCharacter делает два отдельных UPDATE: сначала сбрасывает selected=false у других персонажей, затем ставит selected=true целевому. При сбое второго запроса пользователь остаётся без выбранного героя. В БД нет partial unique index на один selected=true на пользователя. profiles.selected_character_id также существует как отдельное поле, но characterApi обновляет только characters.selected; нужно выбрать один source of truth.

Решение: один RPC transaction, constraint на единственного выбранного живого персонажа, убрать дублирующий profile field либо синхронизировать его транзакционно.

### MEDIUM — client admin gate доверяет user_metadata fallback

authStore.fallbackProfile читает role из user.user_metadata.role. Supabase user_metadata — пользовательские метаданные, поэтому они не должны быть источником полномочий. App.tsx использует profile.role === 'admin' для показа /admin. Когда профиль ещё загружается, отсутствует или запрос падает, fallback может временно сохранить client-side admin role.

Backend RLS всё равно должен оставаться настоящей границей безопасности, и найденный SQL защищает profiles.role. Но UI gate не должен доверять user_metadata. При отсутствии подтверждённой строки profiles роль должна быть user; admin privileges должны проверяться на серверной стороне для каждой привилегированной операции.

### MEDIUM — QA mock в production может отключить cloud и открыть admin UI

qaMock.ts намеренно разрешает local QA mode при VITE_QA_MOCK=1; код предупреждает, что в production это означает локальные сейвы и доступ к /admin для вошедшего пользователя. Предупреждение не заменяет CI запрет.

Решение: production build должен завершаться ошибкой, если VITE_QA_MOCK включён, кроме отдельного preview artifact с явным маркированием.

### LOW — API server пока health-only, но CORS открыт

artifacts/api-server использует cors() без allowlist и содержит только /api/healthz. Пока это не создаёт известной бизнес-уязвимости, но при добавлении игровых endpoints нельзя оставлять wildcard CORS без auth/rate limits/schema validation.

## 3. Положительные архитектурные решения

- Не использовать service_role в браузере.
- RLS на всех пользовательских таблицах.
- Защита привилегированных profile fields через DB trigger + CHECK.
- Уникальность ника проверяется через SECURITY DEFINER RPC, чтобы anon/authenticated могли проверять глобальную занятость.
- Soft delete сохраняет историю персонажа.
- QA mock изолирован от Supabase и имеет явный dev/build flag.

## 4. Рекомендация для IDLE-V2

- Auth provider за интерфейсом; не привязывать game-domain к Supabase SDK.
- Сохранение и character lifecycle — серверные транзакционные операции, не набор независимых клиентских UPDATE.
- Role, purchase currency, rename/avatar entitlements и ownership проверять только сервером/БД.
- JSON save_data валидировать на серверной границе и версионировать; не доверять client JSON.
- Привилегии админки отделить от локального game tuning panel.
- Для всех новых endpoints: Zod validation, explicit CORS allowlist, rate limits, auth + ownership checks, audit log.

Статус: статический review SQL/TS. Никаких запросов к реальному Supabase project, penetration tests или RLS integration tests не выполнялось.
