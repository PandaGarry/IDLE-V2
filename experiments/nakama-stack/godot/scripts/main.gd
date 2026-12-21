extends Control

const SERVER_KEY := "local-dev-server-key"
const SERVER_HOST := "127.0.0.1"
const SERVER_PORT := 7350
const WorldMapViewScript = preload("res://scripts/world_map_view.gd")

var client: NakamaClient
var session: NakamaSession
var player_state: Dictionary = {}

var email_input: LineEdit
var password_input: LineEdit
var character_input: LineEdit
var status_label: Label
var inventory_label: Label
var progression_label: Label
var location_label: Label
var quest_label: Label
var combat_label: Label
var login_button: Button
var create_button: Button
var refresh_button: Button
var action_buttons: Array[Button] = []
var world_map: Control

var resource_actions: VBoxContainer
var travel_actions: VBoxContainer
var crafting_actions: VBoxContainer
var quest_actions: VBoxContainer
var encounter_actions: VBoxContainer
var general_actions: VBoxContainer

func _ready() -> void:
    _build_ui()
    if not ResourceLoader.exists("res://addons/com.heroiclabs.nakama/Nakama.gd"):
        _set_status("Nakama Godot SDK не найден. Запустите scripts/install-nakama-godot-sdk.ps1.")
        _set_controls(false)
        return
    client = Nakama.create_client(SERVER_KEY, SERVER_HOST, SERVER_PORT, "http")
    _set_status("Подключитесь к локальному серверу Nakama.")

func _build_ui() -> void:
    var background := ColorRect.new()
    background.color = Color("#101b24")
    background.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    add_child(background)

    var margin := MarginContainer.new()
    margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    margin.add_theme_constant_override("margin_left", 28)
    margin.add_theme_constant_override("margin_top", 22)
    margin.add_theme_constant_override("margin_right", 28)
    margin.add_theme_constant_override("margin_bottom", 22)
    add_child(margin)

    var scroll := ScrollContainer.new()
    scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
    scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    margin.add_child(scroll)

    var column := VBoxContainer.new()
    column.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    column.add_theme_constant_override("separation", 10)
    scroll.add_child(column)

    var title := Label.new()
    title.text = "ЭТЕЛИЯ · ПЕРВАЯ ВЫЛАЗКА"
    title.add_theme_font_size_override("font_size", 28)
    title.add_theme_color_override("font_color", Color("#f2e7d2"))
    column.add_child(title)

    var subtitle := Label.new()
    subtitle.text = "Nakama authoritative game loop · content-driven Godot client"
    subtitle.add_theme_color_override("font_color", Color("#a9bac2"))
    column.add_child(subtitle)

    world_map = WorldMapViewScript.new()
    world_map.custom_minimum_size = Vector2(320, 220)
    world_map.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    column.add_child(world_map)

    email_input = LineEdit.new()
    email_input.placeholder_text = "Email тестового аккаунта"
    column.add_child(email_input)

    password_input = LineEdit.new()
    password_input.placeholder_text = "Пароль (минимум 8 символов)"
    password_input.secret = true
    column.add_child(password_input)

    login_button = Button.new()
    login_button.text = "Войти / создать тестовый аккаунт"
    login_button.pressed.connect(_on_login_pressed)
    column.add_child(login_button)

    character_input = LineEdit.new()
    character_input.placeholder_text = "Имя героя"
    column.add_child(character_input)

    create_button = Button.new()
    create_button.text = "Создать героя"
    create_button.pressed.connect(_on_create_pressed)
    column.add_child(create_button)

    location_label = _make_info_label(column, "Локация: —")
    progression_label = _make_info_label(column, "Прогресс: —")
    inventory_label = _make_info_label(column, "Инвентарь: —")
    quest_label = _make_info_label(column, "Задания: —")
    combat_label = _make_info_label(column, "Бой: —")

    resource_actions = _make_section(column, "Ресурсы")
    travel_actions = _make_section(column, "Переходы")
    crafting_actions = _make_section(column, "Ремесло")
    quest_actions = _make_section(column, "Задания")
    encounter_actions = _make_section(column, "Встречи")
    general_actions = _make_section(column, "Действия")

    refresh_button = Button.new()
    refresh_button.text = "Обновить состояние с сервера"
    refresh_button.pressed.connect(_on_refresh_pressed)
    column.add_child(refresh_button)

    status_label = Label.new()
    status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    status_label.add_theme_color_override("font_color", Color("#e5bd79"))
    column.add_child(status_label)

    _set_controls(false)

func _make_info_label(parent: VBoxContainer, initial_text: String) -> Label:
    var label := Label.new()
    label.text = initial_text
    label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    label.add_theme_color_override("font_color", Color("#d7e5df"))
    parent.add_child(label)
    return label

func _make_section(parent: VBoxContainer, heading: String) -> VBoxContainer:
    var title := Label.new()
    title.text = heading
    title.add_theme_color_override("font_color", Color("#e5bd79"))
    parent.add_child(title)
    var container := VBoxContainer.new()
    container.add_theme_constant_override("separation", 5)
    parent.add_child(container)
    return container

func _set_controls(connected: bool) -> void:
    if is_instance_valid(create_button):
        create_button.disabled = not connected
    if is_instance_valid(refresh_button):
        refresh_button.disabled = not connected
    for button in action_buttons:
        button.disabled = not connected or player_state.get("character") == null

func _set_status(message: String) -> void:
    if is_instance_valid(status_label):
        status_label.text = message

func _rpc(rpc_id: String, data: Dictionary = {}) -> Variant:
    var result = await client.rpc_async(session, rpc_id, JSON.stringify(data))
    if result == null or result.is_exception():
        _set_status("Ошибка RPC %s: %s" % [rpc_id, str(result)])
        return null
    var parsed = JSON.parse_string(result.payload)
    if typeof(parsed) != TYPE_DICTIONARY:
        _set_status("Сервер вернул некорректный ответ RPC %s." % rpc_id)
        return null
    return parsed

func _on_login_pressed() -> void:
    var email := email_input.text.strip_edges()
    var password := password_input.text
    if email.is_empty() or password.length() < 8:
        _set_status("Укажите email и пароль длиной не менее 8 символов.")
        return

    login_button.disabled = true
    _set_status("Подключение к Nakama…")
    session = await client.authenticate_email_async(email, password)
    login_button.disabled = false
    if session == null or session.is_exception():
        _set_status("Ошибка входа: %s" % str(session))
        return

    _set_status("Вход выполнен. Загружаем опубликованный мир…")
    await _refresh_state()

func _refresh_state() -> void:
    var result = await _rpc("game.bootstrap")
    if result == null:
        return
    player_state = result
    _render_state()
    _set_controls(true)
    if player_state.get("character") == null:
        _set_status("Контент загружен. Создайте героя, чтобы начать.")
    else:
        _set_status("Состояние загружено · версия контента %s" % str(player_state.get("contentVersion", "—")))

func _execute_game_action(action: String, payload: Dictionary) -> void:
    if player_state.get("character") == null:
        _set_status("Сначала создайте героя.")
        return
    var command_id := Crypto.new().generate_random_bytes(16).hex_encode()
    var result = await _rpc("game.execute", {
        "commandId": command_id,
        "action": action,
        "payload": payload
    })
    if result == null:
        return
    await _refresh_state()
    _set_status("Команда %s подтверждена сервером." % action)

func _on_create_pressed() -> void:
    var display_name := character_input.text.strip_edges()
    if display_name.length() < 2:
        _set_status("Имя героя должно содержать минимум 2 символа.")
        return
    var result = await _rpc("player.create_character", {"displayName": display_name})
    if result == null:
        return
    await _refresh_state()
    _set_status("Герой создан и сохранён на сервере.")

func _on_refresh_pressed() -> void:
    await _refresh_state()

func _localized(key: String) -> String:
    var content: Dictionary = player_state.get("content", {})
    var texts: Dictionary = content.get("texts", {})
    var russian: Dictionary = texts.get("ru", {})
    return str(russian.get(key, key))

func _find_item(item_id: String) -> Dictionary:
    var content: Dictionary = player_state.get("content", {})
    for item in content.get("items", []):
        if item.get("id") == item_id:
            return item
    return {}

func _find_location(location_id: String) -> Dictionary:
    var content: Dictionary = player_state.get("content", {})
    for location in content.get("locations", []):
        if location.get("id") == location_id:
            return location
    return {}

func _clear_buttons(container: VBoxContainer) -> void:
    for child in container.get_children():
        child.queue_free()

func _add_dynamic_button(container: VBoxContainer, label: String, callback: Callable, disabled: bool = false) -> void:
    var button := Button.new()
    button.text = label
    button.disabled = disabled
    button.pressed.connect(callback)
    container.add_child(button)
    action_buttons.append(button)

func _rebuild_content_actions() -> void:
    for container in [resource_actions, travel_actions, crafting_actions, quest_actions, encounter_actions, general_actions]:
        _clear_buttons(container)
    action_buttons.clear()

    if player_state.get("character") == null:
        return

    var content: Dictionary = player_state.get("content", {})
    var world: Dictionary = player_state.get("world", {})
    var world_nodes: Dictionary = world.get("nodes", {})
    var inventory: Dictionary = player_state.get("inventory", {})
    var location_id := str(player_state.get("locationId", ""))
    var current_location := _find_location(location_id)

    for node in current_location.get("resourceNodes", []):
        var item := _find_item(str(node.get("itemId", "")))
        var node_id := str(node.get("id", ""))
        var remaining_state: Dictionary = world_nodes.get(node_id, {})
        var remaining := int(remaining_state.get("remaining", 0))
        var item_name := _localized(str(item.get("nameKey", node.get("itemId", "resource"))))
        _add_dynamic_button(
            resource_actions,
            "Собрать: %s · осталось %s" % [item_name, str(remaining)],
            _on_dynamic_gather.bind(node_id),
            remaining <= 0
        )

    for target_id in current_location.get("connections", []):
        var target := _find_location(str(target_id))
        _add_dynamic_button(
            travel_actions,
            "Перейти: %s" % _localized(str(target.get("nameKey", target_id))),
            _on_dynamic_travel.bind(str(target_id))
        )

    for recipe in content.get("recipes", []):
        var can_craft := true
        for ingredient in recipe.get("ingredients", []):
            if int(inventory.get(str(ingredient.get("itemId", "")), 0)) < int(ingredient.get("quantity", 0)):
                can_craft = false
        _add_dynamic_button(
            crafting_actions,
            "Изготовить: %s" % _localized(str(recipe.get("nameKey", recipe.get("id", "recipe")))),
            _on_dynamic_craft.bind(str(recipe.get("id", ""))),
            not can_craft
        )

    var quest_states: Dictionary = player_state.get("quests", {})
    for quest in content.get("quests", []):
        var quest_id := str(quest.get("id", ""))
        var quest_state: Dictionary = quest_states.get(quest_id, {})
        if quest_state.is_empty():
            _add_dynamic_button(
                quest_actions,
                "Принять: %s" % _localized(str(quest.get("titleKey", quest_id))),
                _on_dynamic_quest_accept.bind(quest_id)
            )
        elif quest_state.get("status") == "accepted":
            var complete := true
            var progress: Dictionary = quest_state.get("progress", {})
            for objective in quest.get("objectives", []):
                if int(progress.get(str(objective.get("itemId", "")), 0)) < int(objective.get("quantity", 0)):
                    complete = false
            if complete:
                _add_dynamic_button(
                    quest_actions,
                    "Забрать награду: %s" % _localized(str(quest.get("titleKey", quest_id))),
                    _on_dynamic_quest_claim.bind(quest_id)
                )
            else:
                var quest_progress := Label.new()
                quest_progress.text = "В процессе: %s" % _localized(str(quest.get("titleKey", quest_id)))
                quest_actions.add_child(quest_progress)
        else:
            var claimed := Label.new()
            claimed.text = "Выполнено: %s" % _localized(str(quest.get("titleKey", quest_id)))
            quest_actions.add_child(claimed)

    var combat: Variant = player_state.get("combat")
    if typeof(combat) == TYPE_DICTIONARY:
        _add_dynamic_button(encounter_actions, "Атаковать противника", _on_combat_attack)
    else:
        for enemy in content.get("enemies", []):
            if enemy.get("locationId") == location_id:
                _add_dynamic_button(
                    encounter_actions,
                    "Начать бой: %s" % _localized(str(enemy.get("nameKey", enemy.get("id", "enemy")))),
                    _on_dynamic_combat_start.bind(str(enemy.get("id", "")))
                )

    for item in content.get("items", []):
        var item_id := str(item.get("id", ""))
        var effect: Dictionary = item.get("effect", {})
        if item.get("kind") == "consumable" and not effect.is_empty() and int(inventory.get(item_id, 0)) > 0:
            _add_dynamic_button(
                general_actions,
                "Использовать: %s × %s" % [_localized(str(item.get("nameKey", item_id))), str(inventory.get(item_id, 0))],
                _on_dynamic_item_use.bind(item_id)
            )

    var progression: Dictionary = player_state.get("progression", {})
    if int(progression.get("hp", 0)) < int(progression.get("maxHp", 0)):
        _add_dynamic_button(general_actions, "Передохнуть (+5 HP)", _on_rest)

func _render_state() -> void:
    var character: Variant = player_state.get("character")
    var character_name := "не создан"
    if typeof(character) == TYPE_DICTIONARY:
        character_name = str(character.get("displayName", "без имени"))

    var progression: Dictionary = player_state.get("progression", {})
    var location_id := str(player_state.get("locationId", "—"))
    var location := _find_location(location_id)
    world_map.set_world_state(player_state.get("content", {}), player_state.get("world", {}), location_id)
    location_label.text = "Локация: %s" % _localized(str(location.get("nameKey", location_id)))
    progression_label.text = "Герой: %s · Уровень %s · XP %s · Монеты %s · HP %s/%s" % [
        character_name,
        str(progression.get("level", 1)),
        str(progression.get("xp", 0)),
        str(progression.get("coins", 0)),
        str(progression.get("hp", 0)),
        str(progression.get("maxHp", 0))
    ]

    var inventory: Dictionary = player_state.get("inventory", {})
    var inventory_parts := PackedStringArray()
    for item_id in inventory:
        var item := _find_item(str(item_id))
        var item_name := _localized(str(item.get("nameKey", item_id)))
        inventory_parts.append("%s × %s" % [item_name, str(inventory[item_id])])
    inventory_label.text = "Инвентарь: %s" % (", ".join(inventory_parts) if inventory_parts.size() > 0 else "пусто")

    var quests: Dictionary = player_state.get("quests", {})
    var quest_parts := PackedStringArray()
    for quest_id in quests:
        var quest_state: Dictionary = quests[quest_id]
        quest_parts.append("%s: %s" % [str(quest_id), str(quest_state.get("status", "—"))])
    quest_label.text = "Задания: %s" % (", ".join(quest_parts) if quest_parts.size() > 0 else "нет активных")

    var combat: Variant = player_state.get("combat")
    if typeof(combat) == TYPE_DICTIONARY:
        combat_label.text = "Бой: %s · HP противника %s" % [
            str(combat.get("enemyId", "—")),
            str(combat.get("enemyHp", "—"))
        ]
    else:
        combat_label.text = "Бой: нет активного столкновения"

    if is_instance_valid(create_button):
        create_button.disabled = session == null or character != null
    _rebuild_content_actions()

func _on_dynamic_gather(node_id: String) -> void:
    await _execute_game_action("world.gather", {"nodeId": node_id})

func _on_dynamic_travel(location_id: String) -> void:
    await _execute_game_action("world.travel", {"locationId": location_id})

func _on_dynamic_craft(recipe_id: String) -> void:
    await _execute_game_action("crafting.craft", {"recipeId": recipe_id})

func _on_dynamic_quest_accept(quest_id: String) -> void:
    await _execute_game_action("quests.accept", {"questId": quest_id})

func _on_dynamic_quest_claim(quest_id: String) -> void:
    await _execute_game_action("quests.claim", {"questId": quest_id})

func _on_dynamic_combat_start(enemy_id: String) -> void:
    await _execute_game_action("combat.start", {"enemyId": enemy_id})

func _on_combat_attack() -> void:
    await _execute_game_action("combat.attack", {})

func _on_dynamic_item_use(item_id: String) -> void:
    await _execute_game_action("items.use", {"itemId": item_id})

func _on_rest() -> void:
    await _execute_game_action("player.rest", {})
