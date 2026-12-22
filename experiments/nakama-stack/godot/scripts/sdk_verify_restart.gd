extends SceneTree

const NakamaService = preload("res://addons/com.heroiclabs.nakama/Nakama.gd")
const SERVER_KEY := "local-dev-server-key"
const SERVER_HOST := "127.0.0.1"
const SERVER_PORT := 7350
const SAVE_FILE := "godot-stack-smoke.json"

func _initialize() -> void:
    call_deferred("_run")

func _fail(message: String) -> void:
    push_error(message)
    quit(1)

func _run() -> void:
    var save_path := OS.get_user_data_dir().path_join(SAVE_FILE)
    if not FileAccess.file_exists(save_path):
        _fail("Godot SDK smoke credentials are missing; run sdk_e2e.gd first.")
        return
    var save_file := FileAccess.open(save_path, FileAccess.READ)
    if save_file == null:
        _fail("Could not read temporary Godot SDK test credentials.")
        return
    var credentials = JSON.parse_string(save_file.get_as_text())
    save_file.close()
    if typeof(credentials) != TYPE_DICTIONARY:
        _fail("Godot SDK smoke credentials are invalid.")
        return

    var nakama_service = NakamaService.new()
    root.add_child(nakama_service)
    var client = nakama_service.create_client(SERVER_KEY, SERVER_HOST, SERVER_PORT, "http")
    var session = await client.authenticate_email_async(str(credentials.get("email", "")), str(credentials.get("password", "")), null, false)
    if session == null or session.is_exception():
        _fail("Godot SDK re-authentication after Nakama restart failed: %s" % str(session))
        return

    var bootstrap_result = await client.rpc_async(session, "game.bootstrap", "{}")
    if bootstrap_result == null or bootstrap_result.is_exception():
        _fail("Godot SDK bootstrap after Nakama restart failed: %s" % str(bootstrap_result))
        return
    var state = JSON.parse_string(bootstrap_result.payload)
    if typeof(state) != TYPE_DICTIONARY:
        _fail("Godot SDK received an invalid player state after restart.")
        return
    var character: Variant = state.get("character")
    if typeof(character) != TYPE_DICTIONARY or character.get("displayName") != "Godot SDK Tester":
        _fail("Godot SDK character did not survive Nakama restart.")
        return
    var quests: Dictionary = state.get("quests", {})
    var quest_state: Dictionary = quests.get("quest.first-supplies", {})
    if quest_state.get("status") != "accepted":
        _fail("Godot SDK quest state did not survive Nakama restart.")
        return
    if state.get("contentVersion") != "test-ethelia-slice-003":
        _fail("Godot SDK active content version did not survive Nakama restart.")
        return

    DirAccess.remove_absolute(save_path)
    print("PASS: Godot Nakama SDK re-authenticated after restart and verified durable character, quest and active content state.")
    quit(0)
