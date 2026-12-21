# Реестр текстового игрового контента — первичный проход

Дата: 2026-12-21. Статус: PARTIAL STATIC INVENTORY. Это извлечение текстовых сущностей из выбранного PR #21, а не завершённая Lore Bible и не утверждение всего текста как канона.

## Источники

- IDLE-Test PR #21 head: `a539c17db86058a49c8b053c99efac91574bdf73`.
- `artifacts/my-app/src/data/onboardingStory.ts`
- `artifacts/my-app/src/data/combat/areas.ts`
- `artifacts/my-app/src/data/combat/mobs/{farmlands,forest,graveyard,spiderDen,lavaLake,dragonsLair}.ts`
- `artifacts/my-app/src/data/characters.ts`
- `artifacts/my-app/src/data/types.ts`

## 1. Стартовый сюжет

| ID | Отображаемое имя / событие | Источник | Статус |
|---|---|---|---|
| prologue-continent | Континент Этелия | onboardingStory.ts | CANON (основной premise) |
| prologue-rumors | Молва о лесах, зверях, руде и заработке | onboardingStory.ts | CANON как текст пролога; детали требуют географической проверки |
| prologue-wanderer | Путник, оставляющий прошлое позади | onboardingStory.ts | CANON |
| prologue-city | Вороний Брод | onboardingStory.ts | CANON (название) |
| prologue-tavern | «Топор и Перо» | onboardingStory.ts | CANON (название) |
| prologue-lodge | Дальняя ложа и трактирщик | onboardingStory.ts | CANON как событие; биография/мотивация трактирщика OPEN QUESTION |
| prologue-morning | Утреннее начало дела героя | onboardingStory.ts | CANON |

Важно: комментарий исходника называет тексты «рабочим черновиком v3», при этом отдельно отмечает утверждённые владельцем названия города и таверны. Поэтому названия и базовая premise подтверждены, но каждую художественную фразу не следует автоматически считать неизменяемым каноном.

## 2. Боевые области

В `data/combat/areas.ts` найдено шесть игровых областей:

| ID | Название | Требование | Связанные сущности | Статус лора |
|---|---|---:|---|---|
| farmlands | Дальние фермы | — | chicken, cow, goblin, hobgoblin | DRAFT / gameplay location |
| spider_den | Паучье логово | 15 | cave_slime, spider, giant_spider | DRAFT / gameplay location |
| undead_graveyard | Старое кладбище | 25 | skeleton, bone_archer, undead_warrior | DRAFT / gameplay location |
| forest | Тёмная чаща | 20 | wolf, forest_boar, orc_raider | DRAFT / gameplay location |
| lava_lake | Лавовый берег | 80 | ash_hound, fire_elemental, basalt_orc | DRAFT / gameplay location |
| dragons_lair | Драконья расселина | 100 | green_dragon | DRAFT / gameplay location |

Порядок в массиве не является доказанной географической последовательностью. Уровни доступа — игровые требования, не хронология и не расстояния.

## 3. Монстры и текстовые зацепки

Найдено 17 записей монстров (включая животных, humanoids, undead, elemental и boss). Их `description`, `abilities.description` и `counterplay` смешивают flavour и боевую инструкцию. Только первые два поля могут быть кандидатом на lore text; counterplay — UI/gameplay help.

### Дальние фермы
- `chicken` — пугливая фермерская птица.
- `cow` — упрямый дворовый бык.
- `goblin` — шумный разведчик, зовущий стаю.
- `hobgoblin` — главарь фермерских налётчиков.

### Тёмная чаща
- `wolf` — голодный волк.
- `forest_boar` — косматый зверь с каменной шеей.
- `orc_raider` — разведчик орочьей ватаги, ищущий тропы к деревням.

### Старое кладбище
- `skeleton` — костяной страж старой ограды.
- `bone_archer` — лучник на стене склепа.
- `undead_warrior` — бывший воин княжеской дружины.

### Паучье логово
- `cave_slime` — кислая слизь у входа в логово.
- `spider` — быстрый охотник из боковых ходов.
- `giant_spider` — старая паучиха, связанная с логовом; элита в обычной волне и босс в засаде «Сбора».

### Лавовый берег
- `ash_hound` — обугленный зверь из дыма.
- `fire_elemental` — сгусток жара и угольной пыли.
- `basalt_orc` — орк в почерневшей броне.

### Драконья расселина
- `green_dragon` — молодой дракон из влажной расселины; тестовый босс с фазами.

## 4. Lore leads — не утверждённые выводы

Эти детали следует вынести в OPEN QUESTIONS и проверить по другим исходникам, но нельзя расширять без владельца:
- Орочья «ватага» и поиск троп к деревням предполагают организованную группу/налёт, но не определяют политику орков.
- «Княжеская дружина» — сильная историко-политическая зацепка. Неизвестно, к какому князю/государству она относилась, существовало ли это государство в текущем времени и как дружинник стал undead.
- «Старое кладбище», «стена склепа», «дальние фермы» и «деревни» дают отдельные топонимические/социальные подсказки, но не карту.
- «Лавовый берег», «Драконья расселина» и элементаль задают визуальную фантастику, но не доказывают правила магии или вулканическую геологию мира.
- «Матка логова» — функциональный игровой образ; не выводить из него разум/общество пауков.

## 5. Несоответствия контента и визуальных refs

Найденные на статическом просмотре подозрительные пары:
- `green_dragon` использует `iconPath: characters/animals/animal_11_crocodile`. Вероятный placeholder или ошибочная привязка. Проверить asset manifest и утверждённый арт; не менять без сверки.
- `hobgoblin` использует `characters/mobs/mob_orc`. Возможный placeholder/reuse, требуется визуальная проверка.
- `undead_warrior` и `skeleton` используют общий `mob_skeleton`; может быть намеренным reuse, но проверить читаемость ролей.
- `giant_spider` и `spider` используют общий `mob_spider`; требуется визуальная проверка вариативности.

Это не доказанные ошибки ассетов, пока не просмотрены реальные изображения и не сверены masters/runtime.

## 6. Правила классификации

- `description`: кандидат на flavour text, но не автоматически CANON.
- `abilities[].description`: в основном боевое описание способности; lore-факт только при наличии конкретного утверждения о мире.
- `counterplay`: gameplay instruction, исключить из Lore Bible.
- `area.description`: encounter/gameplay briefing, не географическая статья.
- `name`: stable content label; сам по себе не подтверждает историческую/культурную справку.

## 7. Следующий проход

1. Извлечь все `description/name/title/body` из предметного каталога, ресурсов, экипировки, зон «Сбора», NPC и story data.
2. Найти все usages этих сущностей и проверить соответствие текста и арта.
3. Просмотреть остальные combat files и PR/branch history, а также старые lore/world docs в IDLE-RPG-V2.
4. Построить реестр сущностей с полями: stable ID, label, source path, text type, status, linked IDs, asset path, contradictions, review owner.
5. Только затем создавать полноценные страницы Lore Bible и предлагать новые элементы как DRAFT.

## Ограничение

Этот документ не является полным лор-аудитом обоих репозиториев. Он фиксирует подтверждённые извлечения из выбранного источника и список задач для полного прохода.
