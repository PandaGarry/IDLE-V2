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
    var nakama_service = NakamaService.new()
    root.add_child(nakama_service)
    var client = nakama_service.create_client(SERVER_KEY, SERVER_HOST, SERVER_PORT, "http")
    var email := "godot-smoke-%s@example.com" % str(int(Time.get_unix_time_from_system()))
    var password := "GodotSmoke-Pass-2026!"
    var session = await client.authenticate_email_async(email, password, null, true)
    if session == null or session.is_exception():
        _fail("Godot SDK email authentication failed: %s" % str(session))
        return

    var bootstrap_result = await client.rpc_async(session, "game.bootstrap", "{}")
    if bootstrap_result == null or bootstrap_result.is_exception():
        _fail("Godot SDK game.bootstrap failed: %s" % str(bootstrap_result))
        return
    var bootstrap = JSON.parse_string(bootstrap_result.payload)
    if typeof(bootstrap) != TYPE_DICTIONARY or bootstrap.get("contentVersion") != "test-ethelia-slice-003":
        _fail("Godot SDK did not receive the CMS-published active content version.")
        return

    var character_result = await client.rpc_async(session, "player.create_character", JSON.stringify({"displayName": "Godot SDK Tester"}))
    if character_result == null or character_result.is_exception():
        _fail("Godot SDK character creation failed: %s" % str(character_result))
        return

    var command_id := Crypto.new().generate_random_bytes(16).hex_encode()
    var command_payload := {
        "commandId": command_id,
        "action": "quests.accept",
        "payload": {"questId": "quest.first-supplies"}
    }
    var command_result = await client.rpc_async(session, "game.execute", JSON.stringify(command_payload))
    if command_result == null or command_result.is_exception():
        _fail("Godot SDK game.execute failed: %s" % str(command_result))
        return

    var final_result = await client.rpc_async(session, "game.bootstrap", "{}")
    if final_result == null or final_result.is_exception():
        _fail("Godot SDK final bootstrap failed: %s" % str(final_result))
        return
    var final_state = JSON.parse_string(final_result.payload)
    if typeof(final_state) != TYPE_DICTIONARY:
        _fail("Godot SDK received an invalid final player projection.")
        return
    var character: Variant = final_state.get("character")
    if typeof(character) != TYPE_DICTIONARY or character.get("displayName") != "Godot SDK Tester":
        _fail("Godot SDK character projection did not round-trip.")
        return
    var quests: Dictionary = final_state.get("quests", {})
    var quest_state: Dictionary = quests.get("quest.first-supplies", {})
    if quest_state.get("status") != "accepted":
        _fail("Godot SDK quest command did not round-trip.")
        return

    var save_path := OS.get_user_data_dir().path_join(SAVE_FILE)
    var save_file := FileAccess.open(save_path, FileAccess.WRITE)
    if save_file == null:
        _fail("Could not save temporary Godot SDK test credentials.")
        return
    save_file.store_string(JSON.stringify({"email": email, "password": password}))
    save_file.close()

    print("PASS: Godot Nakama SDK authenticated, loaded CMS content, created a character, executed a quest command and read the persisted projection.")
    quit(0)
