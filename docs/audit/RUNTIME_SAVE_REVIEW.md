# Аудит runtime, offline progress и save boundary — предварительные находки

Дата: 2026-12-21. Источник: IDLE-Test, PR #21 head a539c17db86058a49c8b053c99efac91574bdf73.

## 1. Runtime / tick manager

Файл: artifacts/my-app/src/core/tickManager.ts.

Подтверждено:
- Используется requestAnimationFrame.
- Для сбора вызывается gameStore.tick(now).
- Для боя используется accumulator с фиксированным шагом 100 ms.
- delta для боя ограничивается 10 шагами (1 секунда) за кадр.
- Избыточный accumulator сбрасывается, чтобы не выполнять бесконечный catch-up после заморозки вкладки.

Плюс: ограниченный catch-up защищает от долгого блокирующего цикла и резкого скачка CPU после сна.

Риск/вопрос: после длительного background/sleep часть времени активного боя фактически не симулируется — избыток времени намеренно отбрасывается. Это может быть допустимым продуктовым правилом, но его нужно назвать явно и тестировать. Сейчас offlineProgress.ts считает только «Сбор», упрощённо: базовый предмет зоны + XP, без мобов, редких находок и x2. Бой не включён в offline calculation.

Рекомендация для нового runtime:
- Разделить wall-clock elapsed и monotonic frame delta.
- Явно определить политику боя при закрытии/сне: остановка, безопасное завершение, ограниченный offline simulation или продолжение по серверному времени.
- Не пытаться одним циклом догонять десятки тысяч тиков.
- Для offline simulation использовать отдельную bounded/batched функцию с контрольными точками и детерминированным RNG.

## 2. Combat runtime boundary

Файл combatStore.ts на PR head — около 50 KB. Он использует Zustand, но также напрямую читает/изменяет другие stores и вызывает:
- инвентарь и начисление дропа;
- профиль/характеристики героя и сохранение атрибутов;
- админские rates и переключатели;
- уведомления и гостевой режим;
- каталог предметов и формулы дропа.

Внутри combat tick есть вызовы Math.random для loot/gold; логи получают Date.now timestamps. Модель combatModel принимает RNG в расчётах атаки, но весь сценарий боя ещё не изолирован от внешних источников случайности и побочных эффектов.

Вывод:
- combatModel — хороший кандидат для чистого domain package.
- combatStore — не переносить как самостоятельный доменный модуль. Это orchestration adapter, связанный с текущими Zustand stores.
- Следует выделить чистый combat step: state + input commands + delta + seeded RNG -> next state + emitted events. Отдельный application layer применяет события к inventory/profile/save/UI.
- Loot RNG тоже должен быть инъецируемым и воспроизводимым.

## 3. Offline progression

Файл: artifacts/my-app/src/core/offlineProgress.ts.

Текущая реализация:
- ограничивает длительность настройкой max offline hours;
- вычисляет количество действий по интервалу зоны;
- начисляет XP и один базовый предмет;
- не моделирует encounter, combat, редкий дроп, двойную добычу и сложную цепочку событий;
- напрямую обращается к stores, поэтому это не чистая функция домена.

Это минимально полезный MVP, но не универсальный симулятор offline game runtime. В новом проекте offline calculation должен принимать snapshot, elapsed duration, content/balance version и seed, возвращать новый snapshot и подробный report без побочных эффектов.

## 4. Save boundary

Файлы: lib/saveSchema.ts и lib/saveManager.ts.

Сильные решения:
- единая нормализация на входе в save pipeline;
- ограничение количества элементов инвентаря и допустимых значений;
- поддержка legacy bank -> inventory;
- отдельное определение полного сейва;
- активный бой не записывается как продолжение runtime-сессии;
- настройки отделены от игрового сейва.

Вопросы:
- normalizeSaveData приводит attributes и gearSets через type cast, а не полноценную runtime-валидацию всего дерева. Проверить миграционные функции migrateSaveAttributes/migrateGearSets и поведение на частично повреждённых данных.
- Проверить, как SAVE_VERSION сопоставляется с последовательностью миграций; одного поля version недостаточно без явной стратегии upgrade.
- Проверить восстановление после сбоя записи, резервную копию, конкуренцию cloud/local и конфликт двух устройств.
- Нельзя считать нормализацию полной гарантией безопасности сейва без тестов на fuzz/corrupt inputs.

## 5. Multi-tab arbitration

tabAuthority.ts использует localStorage lease, BroadcastChannel, heartbeat и visibilitychange. Только primary tab пишет autosave; обе вкладки могут продолжать собственные игровые тики/UI.

Плюс: закрывает один класс гонки одновременной записи autosave.

Открытые вопросы:
- lease основан на wall-clock Date.now и localStorage; проверить гонки при одновременном claim, заморозке вкладки и нестабильном storage.
- арбитраж записи не синхронизирует игровые state между вкладками; вторая вкладка может показывать устаревшее состояние.
- multi-tab на одном устройстве и multi-device cloud conflict — разные задачи; не смешивать их.
- Проверить, что pagehide и все ручные save paths также подчиняются выбранной политике.

## 6. Статус проверки

Это статический аудит исходного кода на зафиксированном SHA. Команды проекта не запускались. Никаких тестов не объявляем пройденными. Следующий этап — тесты сценариев и проектирование чистого runtime/save contract в IDLE-V2.


## 7. Cloud save / profile boundary — дополнительная проверка

Проверены characterSave.ts, characterApi.ts, heroPersist.ts, characterAttributes.ts, gearSets.ts и data/balance/loop.ts.

Подтверждено:
- Трёхуровневая модель: Zustand memory -> localStorage autosave примерно каждые 30 секунд -> Supabase character.save_data примерно раз в 3 минуты и при pagehide/visibilitychange.
- Для гостей используется sessionStorage; гостевой прогресс исчезает при закрытии вкладки.
- При активации персонажа reconcileCharacterSave выбирает более свежий полный сейв из local/cloud по savedAt; частичный сейв нового героя не должен затереть inventory/XP.
- Облачный push и локальный autosave ограничиваются primary tab.
- API использует timeout для части сетевых операций; профиль и персонажи разделены.
- Атрибуты героя мигрируют через migrateSaveAttributes с clamp/finite checks; gear sets имеют собственный version: 1 и нормализуются отдельно.

Риски/долг:
1. SAVE_VERSION = 1.0.0 записывается в сейв, но в просмотренных файлах не обнаружена последовательная цепочка миграций по этому version. Основная миграция сделана нормализаторами отдельных блоков/атрибутов. Для новой игры нужен явный ordered migration pipeline с проверяемыми переходами.
2. Cloud write — обычный UPDATE save_data + last_saved_at без видимого compare-and-swap/optimistic concurrency token. При нескольких устройствах или гонке запросов более старый snapshot потенциально может перезаписать новый. Нужно отдельное решение: revision/version, conditional update или server-side conflict policy.
3. reconcileCharacterSave выбирает по savedAt, а не по серверной revision; проверить часы устройств, одинаковые timestamps, stale responses и pagehide races.
4. isValidSave в characterSave.ts повторяет смысл isFullSaveShape из saveSchema. Сейчас критерии близки, но это дублирование правил — использовать один общий контракт.
5. Cloud backup вызывается на visibilitychange/pagehide без гарантии завершения запроса перед закрытием страницы. Браузер может прервать обычный async request; это требует тестов и безопасного autosave interval, а не обещания надёжности pagehide.
6. heroPersist точечно обновляет activeCharacter.saveData в памяти, а облако подхватывает collectSaveData позже. Проверить гонки при смене героя и при незавершённом cloud request.

Положительные решения, которые стоит сохранить:
- Не смешивать локальный и облачный сейв без определения авторитетного snapshot.
- Не позволять неполному профилю затереть полный прогресс.
- Отдельно нормализовать attribute state и gear-set presets.
- Локальная игра должна продолжать работу при недоступности Supabase.


### 8. Offline implementation — точное поведение

Дополнительно прочитан полный core/offlineProgress.ts:
- Функция calculateOfflineProgress не является pure: она сама вызывает playerStore.addXp и inventory.addItem.
- Для каждого offline периода выбирается только первый элемент lootTable зоны через rollOfflineForaging; затем его количество умножается на общее число действий. Это не weighted roll и не имитация каждого цикла.
- За весь период начисляется XP как zone.xp × xpMultiplier × actions.
- Нет rare table, double loot, encounters, mob combat, loot variance, resource depletion, crafting и per-action RNG.
- Если inventory.addItem не смог вместить суммарный предмет, XP всё равно начислен, а предмет не попадает в itemsGained/report. Это может быть допустимым правилом, но сейчас оно не объяснено пользователю и требует отдельного сценария.
- Online rollForagingCycle использует weighted tables и injectable rng, но offline roll использует другой упрощённый путь. Следовательно, онлайн и офлайн экономики расходятся по распределению предметов.

Это не ошибка для раннего MVP автоматически, но для полноценной idle RPG такая разница должна быть осознанной и сбалансированной. Новый simulator должен иметь отдельную offline policy, но использовать те же таблицы/правила, где это необходимо; если упрощение остаётся, его нужно явно определить как game design.
