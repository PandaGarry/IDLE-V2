# Сравнительная матрица систем двух поколений

Дата: 2026-12-21. Статус: первая версия, не окончательный переносной план.

Легенда:
- REUSE — кандидат на повторное использование после проверки.
- REWRITE — сохранить продуктовую идею/контракт, реализацию написать заново.
- ARCHIVE — не включать в новый runtime; оставить как исторический reference.
- INVESTIGATE — недостаточно данных, нужна дополнительная проверка.

| Система | IDLE-Test / Aethelia | IDLE-RPG-V2 | Рекомендация для IDLE-V2 |
|---|---|---|---|
| Основная концепция | 4 столпа / 12 ветвей, герой и единая профессия «Сбор» | Melvor-inspired 24 навыка | REUSE Aethelia product direction; ARCHIVE старую 24-skill модель |
| Прогрессия | Современная система столпов, ветвей и XP | Классические уровни навыков, общий life progression | REUSE Aethelia rules after balance audit; отдельные идеи старой прогрессии INVESTIGATE |
| Предметы | Каталог 630 предметов, 12 тиров, экипировка, уникальные предметы | Широкий предметный каталог с ресурсами для многих навыков | REUSE Aethelia catalog and IDs; сравнить старые crafting materials before archive |
| Профессии | Одна профессия «Сбор», 5 зон | Много gathering/artisan/combat навыков | REUSE Aethelia as current design; INVESTIGATE selective legacy recipes/resources |
| Бой | Main — старая модель; PR #21 — Combat 2.0 MVP | Базовый OSRS-like 1×1 бой | REUSE combatModel selectively; REWRITE runtime/store integration; ARCHIVE legacy combat formula package |
| Мобы/зоны | PR #21 — явные каталоги мобов, роли, intent cycles, abilities, counterplay | Каталоги мобов/зон старого формата | REUSE Aethelia data after validation; INVESTIGATE art mapping and balance |
| Tick/runtime | RAF + 100 ms combat accumulator, bounded catch-up | Аналогичный RAF/accumulator | REWRITE as deterministic runtime with explicit background policy |
| Offline progress | Только базовый «Сбор», без боевых encounters/rare drops | Несколько gathering/artisan paths, node stock/respawn; всё ещё mutates stores | REWRITE unified pure offline simulator; reuse formulas as references only |
| State management | Zustand; PR #21 combat store сильно orchestration-heavy | Zustand stores, много cross-store calls | REWRITE app orchestration boundaries; Zustand may remain UI adapter |
| Save system | Нормализатор, legacy bank→inventory, local/cloud reconcile, tab authority | Save manager/localStorage and older model; migration bank→inventory | REUSE Aethelia save lessons; REWRITE versioned migration pipeline and storage adapter |
| Multi-tab | Lease in localStorage + BroadcastChannel; only primary writes autosave | Need verify | REUSE concept; REWRITE robust lease/conflict handling after tests |
| UI/UX | Стекло таверны, design tokens, reusable kit, responsive improvements in PR #21 | Earlier dark UI / Glassmorphism plan | REUSE visual language and selected components; rebuild page composition to target UX |
| Assets | Большой master/runtime pipeline, 1,136 PNG + 1,136 WebP in tree count | 12 PNG plus attached assets/mockups | REUSE curated Aethelia assets after provenance/duplicate/quality audit |
| Backend | Supabase auth/profile/save path; some Replit workspace scaffolding | Replit workspace/API scaffolding, app uses local stores | INVESTIGATE actual cloud requirements; domain stays backend-agnostic |
| QA/CI | tests, validators, QA scripts; PR reports but no independent run in this audit | typecheck/build, older testing surface | REUSE patterns; add Playwright + CI gates and run in target environment |

## Решения, которые уже можно принять

1. Не переносить 24 навыка из IDLE-RPG-V2 как обязательную основу. Это противоречит более позднему продуктовому направлению Aethelia.
2. Не переносить старые Zustand stores ни из одного проекта как доменную архитектуру.
3. Взять Aethelia item catalog, attribute model, art pipeline и theme/design language как главные кандидаты на selective reuse.
4. Combat 2.0 — важная находка в PR #21, но боевой runtime необходимо перепроектировать вокруг единого deterministic simulation contract.
5. Offline progression обоих проектов не является готовой общей системой. Старый проект шире по навыкам/ресурсным узлам, новый — уже по scope; оба решения зависят от stores.
6. Не переносить backend/API scaffolding только потому, что он есть в workspace. Сначала подтвердить продуктовые требования к cloud sync/auth.

## Что нужно исследовать дальше

- Все документы по прогрессии, XP, балансным кривым и ограничениям уровней.
- Полный цикл сбора: шансы, rare tables, encounter triggers, mastery и offline differences.
- Инвентарь, экипировка, слоты, торговля/продажа и экономика.
- Save migration history, Supabase reconciliation и поведение при потере сети.
- Все ключевые UI screens и адаптивные сценарии.
- Asset manifest, contact sheets, duplicate detection и лицензии.
- Старые системы crafting/artisan из IDLE-RPG-V2: возможно, часть идей пригодится как будущий контент, не как текущая система.
