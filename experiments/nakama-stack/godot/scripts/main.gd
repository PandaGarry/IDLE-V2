extends Control

const SERVER_KEY := "local-dev-server-key"
const SERVER_HOST := "127.0.0.1"
const SERVER_PORT := 7350
const BERRY_NODE_ID := "node.berry-patch"

var client: NakamaClient
var session: NakamaSession
var player_state: Dictionary = {}

var email_input: LineEdit
var password_input: LineEdit
var character_input: LineEdit
var status_label: Label
var inventory_label: Label
var login_button: Button
var create_button: Button
var gather_button: Button
var refresh_button: Button

func _ready() -> void:
    _build_ui()
    if not ClassDB.class_exists("NakamaClient"):
        _set_status("Nakama Godot SDK не найден. Установите SDK 3.4.0 по инструкции в README.")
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
    margin.add_theme_constant_override("margin_left", 36)
    margin.add_theme_constant_override("margin_top", 28)
    margin.add_theme_constant_override("margin_right", 36)
    margin.add_theme_constant_override("margin_bottom", 28)
    add_child(margin)

    var column := VBoxContainer.new()
    column.add_theme_constant_override("separation", 14)
    margin.add_child(column)

    var title := Label.new()
    title.text = "ЭТЕЛИЯ · ПЕРВАЯ ВЫЛАЗКА"
    title.add_theme_font_size_override("font_size", 30)
    title.add_theme_color_override("font_color", Color("#f2e7d2"))
    column.add_child(title)

    var subtitle := Label.new()
    subtitle.text = "Тестовый сценарий: дальняя ложа → лесная поляна → сбор ягод → сохранение"
    subtitle.add_theme_color_override("font_color", Color("#a9bac2"))
    column.add_child(subtitle)

    email_input = LineEdit.new()
    email_input.placeholder_text = "Email (для теста можно использовать новый адрес)"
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

    gather_button = Button.new()
    gather_button.text = "Собрать ягоды"
    gather_button.pressed.connect(_on_gather_pressed)
    column.add_child(gather_button)

    refresh_button = Button.new()
    refresh_button.text = "Обновить состояние"
    refresh_button.pressed.connect(_on_refresh_pressed)
    column.add_child(refresh_button)

    inventory_label = Label.new()
    inventory_label.add_theme_color_override("font_color", Color("#d7e5df"))
    column.add_child(inventory_label)

    status_label = Label.new()
    status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    status_label.add_theme_color_override("font_color", Color("#e5bd79"))
    column.add_child(status_label)

    _set_controls(false)

func _set_controls(connected: bool) -> void:
    if is_instance_valid(create_button):
        create_button.disabled = not connected
        gather_button.disabled = not connected
        refresh_button.disabled = not connected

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

    _set_status("Вход выполнен. Загружаем состояние персонажа…")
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
        _set_status("Персонаж ещё не создан. Введите имя героя.")
    else:
        _set_status("Состояние получено от Nakama. Версия контента: %s" % player_state.get("contentVersion", "—"))

func _on_create_pressed() -> void:
    var display_name := character_input.text.strip_edges()
    if display_name.length() < 2:
        _set_status("Имя героя должно содержать минимум 2 символа.")
        return
    var result = await _rpc("player.create_character", {"displayName": display_name})
    if result == null:
        return
    player_state["character"] = result.get("character")
    player_state["inventory"] = result.get("inventory", {})
    _render_state()
    _set_status("Герой создан на сервере.")

func _on_gather_pressed() -> void:
    if player_state.get("character") == null:
        _set_status("Сначала создайте героя.")
        return
    var command_id := Crypto.new().generate_random_bytes(16).hex_encode()
    var result = await _rpc("world.gather", {
        "commandId": command_id,
        "nodeId": BERRY_NODE_ID
    })
    if result == null:
        return
    player_state["inventory"] = result.get("inventory", {"berries": 0})
    _render_state()
    _set_status("Сбор подтверждён сервером. Остаток узла: %s" % str(result.get("nodeRemaining", "?")))

func _on_refresh_pressed() -> void:
    await _refresh_state()

func _render_state() -> void:
    var character: Variant = player_state.get("character")
    var character_name := "не создан"
    if typeof(character) == TYPE_DICTIONARY:
        character_name = str(character.get("displayName", "без имени"))
    var inventory: Dictionary = player_state.get("inventory", {})
    inventory_label.text = "Герой: %s    |    Ягоды: %s    |    Травы: %s    |    Ветки: %s    |    Тоники: %s" % [
        character_name,
        str(inventory.get("item.wild-berries", 0)),
        str(inventory.get("item.bitter-herb", 0)),
        str(inventory.get("item.dry-branch", 0)),
        str(inventory.get("item.field-tonic", 0))
    ]
