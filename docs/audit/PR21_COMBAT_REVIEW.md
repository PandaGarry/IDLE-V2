# IDLE-Test PR #21 — предварительный review Combat 2.0

Дата: 2026-12-21. Проверенный head: a539c17db86058a49c8b053c99efac91574bdf73. PR: https://github.com/PandarryGarry/IDLE-Test/pull/21. Состояние: OPEN, NOT MERGED. Base main: dacbf5281805bdb578f1e29f6affc1c5809dc378.

## Подтверждено просмотром

- PR содержит 38 commits и 119 изменённых файлов.
- Описание PR заявляет typecheck, 82/82 pillar tests, каталог 630/0, color validation и build. Это заявления автора PR; в текущей среде тесты повторно не запускались.
- COMBAT_MODEL_PILLARS.md на head объявляет Combat 2.0 MVP реализованным.
- domain/combat/combatModel.ts содержит типы и расчёты статов, PRD, атак, намерений, целей и прогноза риска; импортирует доменные функции и balance data, не React/Zustand.
- data/balance/combat.ts централизует интервалы, caps, тактики, стратегии, босс-фазы, стаи и risk parameters.
- data/combat/areas.ts описывает шесть зон; data/combat/mobs/* хранит мобов с ролью, тегами, циклом намерений, способностями, контр-игрой и дропом.
- CombatPage.tsx: diff +1038/-416 строк — требуется отдельная визуальная и accessibility проверка.
- combatStore.ts связывает модель с runtime state, таймерами, целями, отчётами и legacy-полями.

## Оценка

Это ценный кандидат для повторного использования, но не готовый к слепому переносу пакет.

Сильные стороны:
1. Разделение domain model и balance constants.
2. Каталог мобов вместо поведения, зашитого в UI или id.
3. Телеграфы и counterplay создают понятные тактические решения.
4. Стаи 1×N, приоритеты целей, босс-фазы и отчёт боя.
5. Тесты модели добавлены в test:pillars.
6. Игровые правила вынесены из React-компонентов.

Риски и вопросы:
1. Полностью проверить combatStore: таймеры, RNG, background/pause, death/recovery и связь с общим tick manager.
2. Проверить детерминизм RNG и стабильность порядка событий при offline catch-up.
3. Проверить потребителей legacy-полей currentMonster/enemyHp и определить срок их удаления.
4. Проверить баланс симуляциями уровней, экипировки, стай и боссов; unit tests сами по себе не доказывают баланс.
5. Валидировать ссылки мобов на зоны, иконки, способности, дропы и диапазоны статов.
6. Проверить доступность, мобильные размеры, длинные логи, пустые состояния и частоту обновлений UI.
7. Сверить исторические разделы спецификации с единственным runtime source of truth — balance data.

## Решение о переносе

- combatModel.ts — REUSE AFTER REVIEW.
- data/balance/combat.ts — REUSE AFTER BALANCE AUDIT.
- areas.ts и mobs — REUSE AFTER CONTENT VALIDATION.
- combatStore.ts — REWRITE/ADAPT под единый runtime/tick scheduler.
- CombatPage.tsx — VISUAL REFERENCE + SELECTIVE REUSE.
- PR #21 целиком — не merge автоматически.

## Следующие проверки

- [ ] Прочитать combatModel.ts полностью и пройти публичные функции.
- [ ] Прочитать combatModel.test.ts и проверить edge cases.
- [ ] Разобрать combatStore и связи с gameStore/tickManager/offline calc.
- [ ] Проверить start/finish combat, auto-eat, death/recovery.
- [ ] Проверить RNG, pause/background и catch-up.
- [ ] Проверить ссылки мобов на зоны/иконки/дроп.
- [ ] Повторить тесты в исполняемой среде.
- [ ] Провести конечные симуляции баланса.

Проверка ограничена PR metadata, списком файлов, спецификацией, моделью, balance, зонами, одним mob-файлом и package.json. Это не полный code review; тесты в исполняемой среде не запускались.


## 6. Уточнение после проверки второй страницы PR diff

GitHub API вернул вторую страницу изменённых файлов. Подтверждено, что PR #21 действительно меняет combatStore: **+1185 / -144 строк**, gameStore: +26 / -3, notificationsStore: +98 / -3; добавляет scripts/qa/combat.mjs (+183). Следовательно, combatStore в PR существенно отличается от main; предыдущий обзор оценивал head-код, но не имел ещё полной статистики его diff.

Дополнительные подтверждения по runtime:
- combatStore содержит отдельный tickCombat(deltaMs), но orchestration напрямую связывает боевую симуляцию с несколькими Zustand stores и side effects.
- В combat tick loot/gold используют Math.random; несмотря на RNG-параметры в чистых функциях combatModel, весь бой пока не воспроизводим end-to-end через единый seed.
- tickManager использует requestAnimationFrame и 100 ms accumulator, ограничивая catch-up максимумом 10 шагов за кадр (1 секунда). Избыточное время сбрасывается. Это защищает от бесконечного цикла, но означает, что длительный background/sleep не симулируется полностью.
- offlineProgress.ts считает только базовый «Сбор» без боя, редких находок и encounter; реализация напрямую обращается к stores.

Подробная карта рисков и рекомендаций вынесена в docs/audit/RUNTIME_SAVE_REVIEW.md.
