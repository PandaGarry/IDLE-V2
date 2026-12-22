extends Control

const SERVER_KEY := "local-dev-server-key"
const SERVER_HOST := "127.0.0.1"
const SERVER_PORT := 7350
const WorldMapViewScript = preload("res://scripts/world_map_view.gd")

const COLOR_BG := Color("#111a20")
const COLOR_PANEL := Color("#1b2930")
const COLOR_PANEL_ALT := Color("#22343b")
const COLOR_TEXT := Color("#edf2e8")
const COLOR_MUTED := Color("#9fb1ae")
const COLOR_ACCENT := Color("#d5aa68")
const COLOR_GREEN := Color("#8caf91")
const COLOR_RED := Color("#d47c70")

var client: NakamaClient
var session: NakamaSession
var player_state: Dictionary = {}

var email_input: LineEdit
var password_input: LineEdit
var character_input: LineEdit
var status_label: Label
var connection_label: Label
var inventory_label: Label
var progression_label: Label
var location_label: Label
var quest_label: Label
var combat_label: Label
var login_button: Button
var create_button: Button
var refresh_button: Button
var auth_panel: PanelContainer
var character_panel: PanelContainer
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
        _set_status("Nakama SDK не найден. Запустите scripts/install-nakama-godot-sdk.ps1.")
        _set_controls(false)
        return
    client = Nakama.create_client(SERVER_KEY, SERVER_HOST, SERVER_PORT, "http")
    _set_status("Сервер готов. Войдите или создайте тестовый аккаунт.")

func _panel_style(color: Color = COLOR_PANEL, border: Color = Color("#34474a")) -> StyleBoxFlat:
    var style := StyleBoxFlat.new()
    style.bg_color = color
    style.border_color = border
    style.set_border_width_all(1)
    style.set_corner_radius_all(12)
    style.content_margin_left = 16
    style.content_margin_top = 14
    style.content_margin_right = 16
    style.content_margin_bottom = 14
    return style

func _style_button(button: Button, accent: bool = false) -> void:
    var base := Color("#3a514e")
    var over := Color("#4b6960")
    var down := Color("#2c403d")
    if accent:
        base = Color("#9b7544")
        over = Color("#b18a55")
        down = Color("#795a35")
    var normal := StyleBoxFlat.new()
    normal.bg_color = base
    normal.set_corner_radius_all(8)
    normal.content_margin_left = 12
    normal.content_margin_right = 12
    normal.content_margin_top = 9
    normal.content_margin_bottom = 9
    var hover := normal.duplicate() as StyleBoxFlat
    hover.bg_color = over
    var pressed := normal.duplicate() as StyleBoxFlat
    pressed.bg_color = down
    var disabled := normal.duplicate() as StyleBoxFlat
    disabled.bg_color = Color("#303b3e")
    button.add_theme_stylebox_override("normal", normal)
    button.add_theme_stylebox_override("hover", hover)
    button.add_theme_stylebox_override("pressed", pressed)
    button.add_theme_stylebox_override("disabled", disabled)
    button.add_theme_color_override("font_color", COLOR_TEXT)
    button.add_theme_color_override("font_hover_color", Color("#ffffff"))
    button.add_theme_color_override("font_disabled_color", Color("#82908d"))
    button.add_theme_font_size_override("font_size", 14)
    button.custom_minimum_size.y = 42
    button.size_flags_horizontal = Control.SIZE_EXPAND_FILL

func _build_ui() -> void:
    var background := ColorRect.new()
    background.color = COLOR_BG
    background.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    add_child(background)

    var outer := MarginContainer.new()
    outer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    outer.add_theme_constant_override("margin_left", 22)
    outer.add_theme_constant_override("margin_top", 18)
    outer.add_theme_constant_override("margin_right", 22)
    outer.add_theme_constant_override("margin_bottom", 16)
    add_child(outer)

    var page := VBoxContainer.new()
    page.add_theme_constant_override("separation", 14)
    outer.add_child(page)

    var header := HBoxContainer.new()
    header.add_theme_constant_override("separation", 12)
    page.add_child(header)

    var brand := VBoxContainer.new()
    brand.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    header.add_child(brand)
    var title := Label.new()
    title.text = "ЭТЕЛИЯ"
    title.add_theme_font_size_override("font_size", 27)
    title.add_theme_color_override("font_color", COLOR_TEXT)
    brand.add_child(title)
    var subtitle := Label.new()
    subtitle.text = "ПЕРВАЯ ВЫЛАЗКА  ·  ИССЛЕДОВАТЕЛЬСКИЙ ПРОТОТИП"
    subtitle.add_theme_font_size_override("font_size", 11)
    subtitle.add_theme_color_override("font_color", COLOR_MUTED)
    brand.add_child(subtitle)

    connection_label = Label.new()
    connection_label.text = "●  ОЖИДАНИЕ ВХОДА"
    connection_label.add_theme_color_override("font_color", COLOR_ACCENT)
    connection_label.add_theme_font_size_override("font_size", 12)
    connection_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
    header.add_child(connection_label)

    var separator := HSeparator.new()
    page.add_child(separator)

    var body := HBoxContainer.new()
    body.size_flags_vertical = Control.SIZE_EXPAND_FILL
    body.add_theme_constant_override("separation", 16)
    page.add_child(body)

    var sidebar_scroll := ScrollContainer.new()
    sidebar_scroll.custom_minimum_size.x = 300
    sidebar_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
    sidebar_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
    body.add_child(sidebar_scroll)
    var sidebar := VBoxContainer.new()
    sidebar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    sidebar.add_theme_constant_override("separation", 12)
    sidebar_scroll.add_child(sidebar)

    auth_panel = PanelContainer.new()
    auth_panel.add_theme_stylebox_override("panel", _panel_style())
    sidebar.add_child(auth_panel)
    var auth_content := VBoxContainer.new()
    auth_content.add_theme_constant_override("separation", 9)
    auth_panel.add_child(auth_content)
    _add_panel_heading(auth_content, "УЧЁТНАЯ ЗАПИСЬ")
    var auth_hint := Label.new()
    auth_hint.text = "Используйте отдельный тестовый аккаунт. Прогресс хранится на сервере Nakama."
    auth_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    auth_hint.add_theme_font_size_override("font_size", 12)
    auth_hint.add_theme_color_override("font_color", COLOR_MUTED)
    auth_content.add_child(auth_hint)

    email_input = LineEdit.new()
    email_input.placeholder_text = "Электронная почта"
    email_input.custom_minimum_size.y = 40
    auth_content.add_child(email_input)
    password_input = LineEdit.new()
    password_input.placeholder_text = "Пароль (от 8 символов)"
    password_input.secret = true
    password_input.custom_minimum_size.y = 40
    auth_content.add_child(password_input)
    login_button = Button.new()
    login_button.text = "Войти / зарегистрироваться"
    _style_button(login_button, true)
    login_button.pressed.connect(_on_login_pressed)
    auth_content.add_child(login_button)

    character_panel = PanelContainer.new()
    character_panel.add_theme_stylebox_override("panel", _panel_style())
    sidebar.add_child(character_panel)
    var character_content := VBoxContainer.new()
    character_content.add_theme_constant_override("separation", 9)
    character_panel.add_child(character_content)
    _add_panel_heading(character_content, "ВАШ ПУТНИК")
    var character_hint := Label.new()
    character_hint.text = "После входа создайте героя. Это отдельный игровой персонаж, привязанный к аккаунту."
    character_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    character_hint.add_theme_font_size_override("font_size", 12)
    character_hint.add_theme_color_override("font_color", COLOR_MUTED)
    character_content.add_child(character_hint)
    character_input = LineEdit.new()
    character_input.placeholder_text = "Имя персонажа"
    character_input.custom_minimum_size.y = 40
    character_content.add_child(character_input)
    create_button = Button.new()
    create_button.text = "Создать персонажа"
    _style_button(create_button, true)
    create_button.pressed.connect(_on_create_pressed)
    character_content.add_child(create_button)

    var help_panel := PanelContainer.new()
    help_panel.add_theme_stylebox_override("panel", _panel_style(COLOR_PANEL_ALT))
    sidebar.add_child(help_panel)
    var help_content := VBoxContainer.new()
    help_panel.add_child(help_content)
    _add_panel_heading(help_content, "КАК ИГРАТЬ")
    var help_text := Label.new()
    help_text.text = "1. Войдите в аккаунт.\n2. Создайте героя.\n3. Изучайте карту и собирайте ресурсы.\n4. Выполняйте задания, создавайте предметы и сражайтесь.\n\nВсе важные действия проверяет и сохраняет сервер."
    help_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    help_text.add_theme_font_size_override("font_size", 12)
    help_text.add_theme_color_override("font_color", COLOR_MUTED)
    help_content.add_child(help_text)

    var main_scroll := ScrollContainer.new()
    main_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    main_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
    main_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
    body.add_child(main_scroll)
    var main_column := VBoxContainer.new()
    main_column.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    main_column.add_theme_constant_override("separation", 12)
    main_scroll.add_child(main_column)

    var map_panel := PanelContainer.new()
    map_panel.add_theme_stylebox_override("panel", _panel_style())
    main_column.add_child(map_panel)
    var map_content := VBoxContainer.new()
    map_content.add_theme_constant_override("separation", 8)
    map_panel.add_child(map_content)
    _add_panel_heading(map_content, "МИР ВОКРУГ ВАС")
    var map_hint := Label.new()
    map_hint.text = "Золотая отметка показывает ваше текущее местоположение. Линии обозначают доступные переходы."
    map_hint.add_theme_font_size_override("font_size", 12)
    map_hint.add_theme_color_override("font_color", COLOR_MUTED)
    map_content.add_child(map_hint)
    world_map = WorldMapViewScript.new()
    world_map.custom_minimum_size = Vector2(460, 290)
    world_map.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    map_content.add_child(world_map)

    var status_panel := PanelContainer.new()
    status_panel.add_theme_stylebox_override("panel", _panel_style())
    main_column.add_child(status_panel)
    var status_content := VBoxContainer.new()
    status_content.add_theme_constant_override("separation", 7)
    status_panel.add_child(status_content)
    _add_panel_heading(status_content, "СОСТОЯНИЕ ПЕРСОНАЖА")
    location_label = _make_info_label(status_content, "Местоположение: войдите в аккаунт")
    progression_label = _make_info_label(status_content, "Уровень и характеристики: —")
    inventory_label = _make_info_label(status_content, "Инвентарь: —")
    quest_label = _make_info_label(status_content, "Задания: —")
    combat_label = _make_info_label(status_content, "Сражение: нет")

    var actions_panel := PanelContainer.new()
    actions_panel.add_theme_stylebox_override("panel", _panel_style())
    main_column.add_child(actions_panel)
    var actions_content := VBoxContainer.new()
    actions_content.add_theme_constant_override("separation", 10)
    actions_panel.add_child(actions_content)
    _add_panel_heading(actions_content, "ДЕЙСТВИЯ")
    var action_hint := Label.new()
    action_hint.text = "Список формируется из опубликованного игрового контента и текущего состояния мира."
    action_hint.add_theme_font_size_override("font_size", 12)
    action_hint.add_theme_color_override("font_color", COLOR_MUTED)
    actions_content.add_child(action_hint)
    var action_grid := GridContainer.new()
    action_grid.columns = 2
    action_grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    action_grid.add_theme_constant_override("h_separation", 14)
    action_grid.add_theme_constant_override("v_separation", 12)
    actions_content.add_child(action_grid)
    resource_actions = _make_section(action_grid, "СБОР РЕСУРСОВ")
    travel_actions = _make_section(action_grid, "ПЕРЕМЕЩЕНИЕ")
    crafting_actions = _make_section(action_grid, "РЕМЕСЛО")
    quest_actions = _make_section(action_grid, "ЗАДАНИЯ")
    encounter_actions = _make_section(action_grid, "СРАЖЕНИЕ")
    general_actions = _make_section(action_grid, "ПРЕДМЕТЫ И ОТДЫХ")

    var footer := HBoxContainer.new()
    footer.add_theme_constant_override("separation", 10)
    main_column.add_child(footer)
    refresh_button = Button.new()
    refresh_button.text = "↻  Синхронизировать с сервером"
    _style_button(refresh_button)
    refresh_button.pressed.connect(_on_refresh_pressed)
    footer.add_child(refresh_button)

    status_label = Label.new()
    status_label.text = "Ожидаем подключения."
    status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    status_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    status_label.add_theme_color_override("font_color", COLOR_ACCENT)
    status_label.add_theme_font_size_override("font_size", 12)
    footer.add_child(status_label)

    _set_controls(false)
    character_panel.visible = false

func _add_panel_heading(parent: Container, text_value: String) -> void:
    var heading := Label.new()
    heading.text = text_value
    heading.add_theme_font_size_override("font_size", 13)
    heading.add_theme_color_override("font_color", COLOR_ACCENT)
    parent.add_child(heading)

func _make_info_label(parent: Container, initial_text: String) -> Label:
    var label := Label.new()
    label.text = initial_text
    label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    label.add_theme_color_override("font_color", COLOR_TEXT)
    label.add_theme_font_size_override("font_size", 14)
    parent.add_child(label)
    return label

func _make_section(parent: Container, heading: String) -> VBoxContainer:
    var section := VBoxContainer.new()
    section.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    section.add_theme_constant_override("separation", 7)
    parent.add_child(section)
    var title := Label.new()
    title.text = heading
    title.add_theme_font_size_override("font_size", 12)
    title.add_theme_color_override("font_color", COLOR_GREEN)
    section.add_child(title)
    return section

func _set_controls(connected: bool) -> void:
    if is_instance_valid(login_button):
        login_button.disabled = connected
    if is_instance_valid(create_button):
        create_button.disabled = not connected or player_state.get("character") != null
    if is_instance_valid(refresh_button):
        refresh_button.disabled = not connected
    for button in action_buttons:
        button.disabled = not connected or player_state.get("character") == null
    if is_instance_valid(auth_panel):
        auth_panel.visible = not connected
    if is_instance_valid(character_panel):
        character_panel.visible = connected and player_state.get("character") == null
    if is_instance_valid(connection_label):
        connection_label.text = "●  ПОДКЛЮЧЕНО" if connected else "●  ОЖИДАНИЕ ВХОДА"
        connection_label.add_theme_color_override("font_color", COLOR_GREEN if connected else COLOR_ACCENT)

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
    _style_button(button)
    button.pressed.connect(callback)
    container.add_child(button)
    action_buttons.append(button)

func _rebuild_content_actions() -> void:
    for container in [resource_actions, travel_actions, crafting_actions, quest_actions, encounter_actions, general_actions]:
        _clear_buttons(container)
    action_buttons.clear()

    if player_state.get("character") == null:
        for container in [resource_actions, travel_actions, crafting_actions, quest_actions, encounter_actions, general_actions]:
            var hint := Label.new()
            hint.text = "Создайте персонажа, чтобы открыть действия."
            hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
            hint.add_theme_color_override("font_color", COLOR_MUTED)
            hint.add_theme_font_size_override("font_size", 12)
            container.add_child(hint)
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
    location_label.text = "МЕСТОПОЛОЖЕНИЕ  ·  %s" % _localized(str(location.get("nameKey", location_id)))
    progression_label.text = "ПЕРСОНАЖ  ·  %s     УРОВЕНЬ  %s     ОПЫТ  %s     МОНЕТЫ  %s     ЗДОРОВЬЕ  %s/%s" % [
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
    inventory_label.text = "ИНВЕНТАРЬ  ·  %s" % ("   |   ".join(inventory_parts) if inventory_parts.size() > 0 else "пока пуст")

    var quests: Dictionary = player_state.get("quests", {})
    var quest_parts := PackedStringArray()
    for quest_id in quests:
        var quest_state: Dictionary = quests[quest_id]
        var quest_title := str(quest_id)
        for quest_definition in player_state.get("content", {}).get("quests", []):
            if str(quest_definition.get("id", "")) == str(quest_id):
                quest_title = _localized(str(quest_definition.get("titleKey", quest_id)))
                break
        var quest_status := "выполнено" if quest_state.get("status") == "claimed" else "в процессе"
        quest_parts.append("%s — %s" % [quest_title, quest_status])
    quest_label.text = "ЗАДАНИЯ  ·  %s" % ("; ".join(quest_parts) if quest_parts.size() > 0 else "пока нет принятых заданий")

    var combat: Variant = player_state.get("combat")
    if typeof(combat) == TYPE_DICTIONARY:
        combat_label.text = "СРАЖЕНИЕ  ·  %s     ЗДОРОВЬЕ ПРОТИВНИКА  %s" % [
            str(combat.get("enemyId", "—")),
            str(combat.get("enemyHp", "—"))
        ]
    else:
        combat_label.text = "СРАЖЕНИЕ  ·  сейчас вы не в бою"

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
