# Расширенный системный аудит — находки второго прохода

Дата: 2026-12-21. Статус: STATIC REVIEW. Источники: IDLE-Test PR #21 head a539c17db86058a49c8b053c99efac91574bdf73, IDLE-Test main dacbf5281805bdb578f1e29f6affc1c5809dc378, IDLE-RPG-V2 main f77704f55e9626f30861128b2f04e0e1c10954f4.

## 1. Источники истины и управление работой
В IDLE-Test зрелая дисциплина handoff: NEXT_CHAT_HANDOFF.md определяет себя и верх DEVLOG как текущую правду; запрещает менять main без команды владельца; фиксирует owner-only операции для Supabase и CI. Этот процессный паттерн полезен, но устаревшие команды/ограничения Arena нельзя переносить буквально. В IDLE-V2 он адаптирован в PR-only, read-only sources, явные test evidence и AGENTS.md.

Историческое архитектурное расхождение: FORAGING_V2_DESIGN.md говорит «Store — весь процесс», тогда как более поздний handoff/architecture law требует domain без прямого доступа к stores. Для нового проекта применять строгую границу: domain rules чистые; application orchestration связывает domain, persistence и state adapters.

## 2. Профессия «Сбор»
Зафиксированные решения из FORAGING_V2_DESIGN.md:
- пять зон; «Зачарованная чаща» исключена из первой версии;
- offline reward упрощён до базового наиболее частого предмета зоны + XP;
- jackpot удалён;
- слабый моб доступен с первой зоны, опасность растёт по зонам;
- скорость зависит от Темпа, cap 40%;
- XP использует общий game rate;
- encounter прерывает сбор и переводит игрока в бой;
- фиксированные цены продажи; допускается только очень ограниченная будущая скидка на покупку;
- бонусы профессии разделены на ранние и мастерские;
- Интуиция слегка влияет на качество/тир и пустой цикл, с малыми cap.

domain/professions/foraging.ts содержит зоны, weighted loot/rare tables, danger pools и цикл с injected RNG — перспективный ADAPT/REUSE-кандидат после тестов. Но core/skillRegistry.ts вызывает Zustand player store прямо из handler; domain/application boundary не чистая. Новый проект должен передавать snapshot игрока в use case, а не импортировать store.

Обязательные тесты:
- веса finite, >= 0, сумма > 0; quantity range valid;
- seeded RNG воспроизводит один и тот же цикл;
- cap скорости 40% и monotonicity Темпа;
- rare/duplicate/encounter probability соблюдают cap;
- encounter прерывает сбор ровно один раз;
- reward application идемпотентен;
- offline reward не может бесконечно фармить rare/x2/encounters.

## 3. Каталог предметов и экипировка
Подтверждено ITEM_SYSTEM_PLAN.md, каталогом и roadmap:
- около 630 записей, 12 тиров экипировки, уники отдельной категорией;
- каталог собран из модулей ресурсов, «Сбора», охоты и gear;
- единый lookup API и validator;
- предметы имеют stable IDs, tier и описание;
- WebP runtime assets; PNG masters не подключаются напрямую в UI;
- в одном из этапов старые ID намеренно не сохранялись, поскольку проект считался greenfield и персонажей не было;
- DB-backed content был планом, а не завершённой реализацией.

Решение: ADAPT data model и catalog validation; REWRITE inventory transaction layer и save coupling. Не считать 630 числом уникальных/финальных approved assets до проверки дублей и статусов.

Тесты: unique IDs; valid category/tier; asset refs; stack limits; inventory capacity; equip slot compatibility; two-handed constraints; set bonus; durability boundaries; sell/buy atomicity; duplicate request idempotency; save migration только если будет решено поддерживать старые сейвы.

## 4. Экономика и разные поколения
IDLE-RPG-V2 содержит более широкие economy modifiers: gear, grade, resource, rune, tool, weather, prices, speed и XP. Это архив идей, не повод механически сливать модель с Aethelia, где зафиксированы фиксированные цены продажи. Следующий audit: связать каждый modifier с фактическим consumer, stacking order и caps; мёртвые modifiers не переносить без gameplay loop.

## 5. Прогрессия и расы
Aethelia: 4 столпа, 12 ветвей; герой до 100 уровня; 99 очков столпов после первого уровня; 20 branch points при выдаче каждые 5 уровней; расы имеют равный стартовый бюджет 4/3/2/1 с разным наклоном; два бесплатных respec за жизнь героя, последующая стоимость не определена.

Хороший дизайн-кандидат, но надо проверить, соответствуют ли реальные branch effects заявленным ролям, нет ли мёртвых/дублирующих узлов. Расовые бонусы — игровая механика, не этнография народов.

## 6. Save/offline/multi-tab
Подтверждено:
- saveManager связывает несколько Zustand stores и local/session storage; это legacy application orchestration, не domain.
- tabAuthority использует localStorage lease, BroadcastChannel, heartbeat 1.5s, TTL 5s; видимая вкладка может забрать lease. Это полезный UX reference, но localStorage lease не строгая распределённая блокировка и не гарантирует атомарность при гонке.
- guest progress хранится в sessionStorage и исчезает после закрытия вкладки (так указано в комментарии к коду).
- offlineAway helper вычисляет длительность отсутствия по последней валидной временной метке; это не полный offline simulator.
- offline «Сбор» упрощён: базовый предмет + XP, без rare/x2/encounter; combat offline в проверенном описании не реализован.
- tick manager ограничивает catch-up боя; избыток времени после длительного background/sleep отбрасывается. Это нужно превратить в явное продуктовое правило и тест.

Рекомендация: command/transaction boundary, versioned save envelope, wall-clock + monotonic separation, single-writer policy, crash-safe checkpoint, conflict detection. Не полагаться только на localStorage lease для multi-device sync; cross-device save требует backend versioning/concurrency.

## 7. CMS implications
CMS schemas покрывают authored data: regions, locations, NPC, factions, dialogue, quests, monsters, items, loot tables, recipes, localized strings и asset refs. Combat simulation, player state, RNG, progression calculations и inventory transactions остаются в game runtime/domain. CMS publish — build artifact; game client не зависит от CMS availability.

## 8. Открытые вопросы
- Полный аудит всех item descriptions и gear lore не завершён.
- NPC, quests, dialogue, factions, calendar, chronology и historical canon пока не обнаружены как цельная модель; продолжить поиск по usages и истории.
- Прочность экипировки отложена; правила ремонта/поломки не утверждены.
- Банк обсуждался как будущая функция, не core implementation.
- Combat offline и multi-device conflict policies не утверждены.
- Economy modifiers IDLE-RPG-V2 требуют проверки фактического использования.

## 9. Ограничения проверки
Это статический просмотр файлов и документации. npm/pnpm scripts, CMS installations, browser E2E и balance simulations в этой среде не запускались.
