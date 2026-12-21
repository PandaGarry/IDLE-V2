# Реестр текстового игрового контента — первичный проход

Дата: 2026-12-21. Статус: PARTIAL STATIC INVENTORY. Источник: IDLE-Test PR #21 head `a539c17db86058a49c8b053c99efac91574bdf73`. Это не полная Lore Bible и не утверждение всех строк как канона.

## Проверенные файлы
- `data/onboardingStory.ts`, `data/characters.ts`, `data/types.ts`
- `data/combat/areas.ts`
- `data/combat/mobs/{farmlands,forest,graveyard,spiderDen,lavaLake,dragonsLair}.ts`
- `NEXT_CHAT_HANDOFF.md`, `DEVLOG.md`, `ROADMAP.md`, `UI_UX_AUDIT.md`, `COMBAT_MODEL_PILLARS.md`
- IDLE-RPG-V2: `readme.md`, `.agents/memory/MEMORY.md`, `.agents/memory/melvor-idle-arch.md`; эти документы преимущественно архитектурные, не lore bible.

## 1. Стартовый сюжет
| ID | Содержание | Статус |
|---|---|---|
| prologue-continent | Этелия — континент | CANON |
| prologue-rumors | Молва о лесах, зверях, руде и возможностях | CANON как текст пролога; география не подтверждена |
| prologue-wanderer | Путник оставляет прошлое позади и начинает заново | CANON |
| prologue-city | Вороний Брод | CANON — название |
| prologue-tavern | «Топор и Перо» | CANON — название |
| prologue-lodge | Трактирщик помогает добраться до дальней ложи | CANON как событие; мотивация трактирщика OPEN QUESTION |
| prologue-morning | Утреннее начало собственного дела героя | CANON |

Исходник называет тексты рабочим черновиком v3, но отдельно отмечает утверждённые владельцем названия города и таверны. Не считать каждую художественную фразу неизменяемой.

## 2. Шесть боевых областей
| ID | Название | Требуемый уровень | Lore status |
|---|---|---:|---|
| farmlands | Дальние фермы | — | DRAFT / gameplay location |
| spider_den | Паучье логово | 15 | DRAFT / gameplay location |
| undead_graveyard | Старое кладбище | 25 | DRAFT / gameplay location |
| forest | Тёмная чаща | 20 | DRAFT / gameplay location |
| lava_lake | Лавовый берег | 80 | DRAFT / gameplay location |
| dragons_lair | Драконья расселина | 100 | DRAFT / gameplay location |

Порядок в массиве не доказывает географическую последовательность. Уровни доступа — игровые требования, не расстояния и не хронология.

## 3. Семнадцать монстров
- Дальние фермы: chicken (Курица), cow (Бык), goblin (Гоблин-дозорный), hobgoblin (Хобгоблин-рубила).
- Тёмная чаща: wolf (Серый волк), forest_boar (Чащобный кабан), orc_raider (Орк-налётчик).
- Старое кладбище: skeleton (Скелет-щитник), bone_archer (Костяной стрелок), undead_warrior (Мёртвый дружинник).
- Паучье логово: cave_slime (Пещерная слизь), spider (Пещерный паук), giant_spider (Матка логова).
- Лавовый берег: ash_hound (Пепельная гончая), fire_elemental (Пепельный элементаль), basalt_orc (Базальтовый орк).
- Драконья расселина: green_dragon (Зелёный дракон).

Descriptions смешивают flavour и gameplay hints. abilities.description и counterplay в основном относятся к боевому UI, а не к историческим фактам.

## 4. Lore leads — не канон
- Орочья «ватага» и поиск троп к деревням намекают на организованную группу/налёты, но не определяют политику орков.
- «Княжеская дружина» в описании Мёртвого дружинника — важная историческая зацепка; неизвестно, к какому князю/государству она относилась и как воин стал undead.
- «Старое кладбище», «стена склепа», «дальние фермы», «деревни» — подсказки, но не карта.
- Лавовый берег, Драконья расселина и элементаль не доказывают правила магии или геологию.
- Матка логова — игровой образ, не доказательство разумного общества пауков.

## 5. Подозрительные visual refs
- `green_dragon` использует `characters/animals/animal_11_crocodile` — вероятный placeholder/ошибочная привязка, проверить изображение.
- `hobgoblin` использует общий `characters/mobs/mob_orc`.
- `undead_warrior` и `skeleton` используют общий `mob_skeleton`.
- `giant_spider` и `spider` используют общий `mob_spider`.
Это кандидаты на проверку, не доказанные ошибки до визуального осмотра.

## 6. Следующий проход
1. Извлечь name/title/description из предметного каталога, ресурсов, экипировки, зон Сбора, NPC, диалогов, квестов и changelog.
2. Проверить usages и соответствие текста/арта.
3. Изучить оставшиеся ветки/PR и старые world/lore документы IDLE-RPG-V2.
4. Реестр: stable ID, label, source path, text type, status, linked IDs, asset path, contradictions, review owner.
5. Создать DRAFT предложения для пробелов, не переводя их в CANON без владельца.

Полная semantic инвентаризация обоих репозиториев ещё не завершена.
