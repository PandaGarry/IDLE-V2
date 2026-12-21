extends Control

const SERVER_KEY := "local-dev-server-key"
const SERVER_HOST := "127.0.0.1"
const SERVER_PORT := 7350
const NODE_BERRIES := "node.berry-patch"
const NODE_HERBS := "node.bitter-herb-patch"
const NODE_BRANCHES := "node.dry-branches"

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

func _ready() -> void:
    _build_ui()
    if not ClassDB.class_exists("NakamaClient"):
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
    subtitle.text = "Nakama authoritative game loop · Godot client · Payload content"
    subtitle.add_theme_color_override("font_color", Color("#a9bac2"))
    column.add_child(subtitle)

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
    progression_label = _make_info_label(column, "Уровень: —")
    inventory_label = _make_info_label(column, "Инвентарь: —")
    quest_label = _make_info_label(column, "Задание: —")
    combat_label = _make_info_label(column, "Бой: —")

    _add_action_button(column, "Собрать ягоды", _on_gather_berries)
    _add_action_button(column, "Собрать лекарственные травы", _on_gather_herbs)
    _add_action_button(column, "Собрать сухие ветки", _on_gather_branches)
    _add_action_button(column, "Перейти на Старую дорогу", _on_travel_road)
    _add_action_button(column, "Вернуться на Шепчущую поляну", _on_travel_forest)
    _add_action_button(column, "Приготовить полевой тоник", _on_craft_tonic)
    _add_action_button(column, "Принять задание «Первые припасы»", _on_accept_quest)
    _add_action_button(column, "Забрать награду за задание", _on_claim_quest)
    _add_action_button(column, "Начать бой с лесным волком", _on_start_combat)
    _add_action_button(column, "Атаковать противника", _on_attack)
    _add_action_button(column, "Использовать полевой тоник", _on_use_tonic)
    _add_action_button(column, "Передохнуть (+5 HP)", _on_rest)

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

func _add_action_button(parent: VBoxContainer, text_value: String, callback: Callable) -> void:
    var button := Button.new()
    button.text = text_value
    button.pressed.connect(callback)
    parent.add_child(button)
    action_buttons.append(button)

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
        _set_status("Серверное состояние загружено · %s" % str(player_state.get("contentVersion", "—")))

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

func _on_gather_berries() -> void:
    await _execute_game_action("world.gather", {"nodeId": NODE_BERRIES})

func _on_gather_herbs() -> void:
    await _execute_game_action("world.gather", {"nodeId": NODE_HERBS})

func _on_gather_branches() -> void:
    await _execute_game_action("world.gather", {"nodeId": NODE_BRANCHES})

func _on_travel_road() -> void:
    await _execute_game_action("world.travel", {"locationId": "location.old-road"})

func _on_travel_forest() -> void:
    await _execute_game_action("world.travel", {"locationId": "location.forest-edge"})

func _on_craft_tonic() -> void:
    await _execute_game_action("crafting.craft", {"recipeId": "recipe.field-tonic"})

func _on_accept_quest() -> void:
    await _execute_game_action("quests.accept", {"questId": "quest.first-supplies"})

func _on_claim_quest() -> void:
    await _execute_game_action("quests.claim", {"questId": "quest.first-supplies"})

func _on_start_combat() -> void:
    await _execute_game_action("combat.start", {"enemyId": "enemy.forest-wolf"})

func _on_attack() -> void:
    await _execute_game_action("combat.attack", {})

func _on_use_tonic() -> void:
    await _execute_game_action("items.use", {"itemId": "item.field-tonic"})

func _on_rest() -> void:
    await _execute_game_action("player.rest", {})

func _on_refresh_pressed() -> void:
    await _refresh_state()

func _render_state() -> void:
    var character: Variant = player_state.get("character")
    var character_name := "не создан"
    if typeof(character) == TYPE_DICTIONARY:
        character_name = str(character.get("displayName", "без имени"))

    var inventory: Dictionary = player_state.get("inventory", {})
    var progression: Dictionary = player_state.get("progression", {})
    var content: Dictionary = player_state.get("content", {})
    var location_id := str(player_state.get("locationId", "—"))
    var location_name := location_id
    var texts: Dictionary = content.get("texts", {})
    var russian: Dictionary = texts.get("ru", {})
    for location in content.get("locations", []):
        if location.get("id") == location_id:
            location_name = str(russian.get(location.get("nameKey", ""), location_id))
            break

    location_label.text = "Локация: %s" % location_name
    progression_label.text = "Герой: %s · Уровень %s · XP %s · Монеты %s · HP %s/%s" % [
        character_name,
        str(progression.get("level", 1)),
        str(progression.get("xp", 0)),
        str(progression.get("coins", 0)),
        str(progression.get("hp", 0)),
        str(progression.get("maxHp", 0))
    ]
    inventory_label.text = "Инвентарь: ягоды %s · травы %s · ветки %s · тоники %s" % [
        str(inventory.get("item.wild-berries", 0)),
        str(inventory.get("item.bitter-herb", 0)),
        str(inventory.get("item.dry-branch", 0)),
        str(inventory.get("item.field-tonic", 0))
    ]

    var quests: Dictionary = player_state.get("quests", {})
    var quest_state: Dictionary = quests.get("quest.first-supplies", {})
    if quest_state.is_empty():
        quest_label.text = "Задание: не принято"
    else:
        var progress: Dictionary = quest_state.get("progress", {})
        quest_label.text = "Задание: %s · ягоды %s/3 · травы %s/2" % [
            str(quest_state.get("status", "—")),
            str(progress.get("item.wild-berries", 0)),
            str(progress.get("item.bitter-herb", 0))
        ]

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
    for button in action_buttons:
        button.disabled = session == null or character == null
