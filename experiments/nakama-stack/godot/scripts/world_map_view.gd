extends Control

var _content: Dictionary = {}
var _world: Dictionary = {}
var _location_id := ""

func set_world_state(content: Dictionary, world: Dictionary, location_id: String) -> void:
    _content = content
    _world = world
    _location_id = location_id
    queue_redraw()

func _localized(key: String) -> String:
    var texts: Dictionary = _content.get("texts", {})
    var russian: Dictionary = texts.get("ru", {})
    return str(russian.get(key, key))

func _draw() -> void:
    draw_rect(Rect2(Vector2.ZERO, size), Color("#172a32"), true)
    draw_rect(Rect2(Vector2.ZERO, size), Color("#3b5960"), false, 2.0)

    var locations: Array = _content.get("locations", [])
    if locations.is_empty():
        return

    var positions: Dictionary = {}
    var count := locations.size()
    for i in range(count):
        var x := size.x * 0.5
        if count > 1:
            x = 64.0 + float(i) * (size.x - 128.0) / float(count - 1)
        positions[str(locations[i].get("id", ""))] = Vector2(x, size.y * 0.42)

    for location in locations:
        var source_id := str(location.get("id", ""))
        var source_pos: Vector2 = positions.get(source_id, Vector2.ZERO)
        for target_id in location.get("connections", []):
            if positions.has(str(target_id)):
                var target_pos: Vector2 = positions[str(target_id)]
                draw_line(source_pos, target_pos, Color("#718a7b"), 5.0, true)

    var font := get_theme_default_font()
    for location in locations:
        var location_id := str(location.get("id", ""))
        var point: Vector2 = positions.get(location_id, Vector2.ZERO)
        var is_current := location_id == _location_id
        var fill := Color("#648a72")
        if is_current:
            fill = Color("#d7ad67")
        draw_circle(point, 22.0, fill)
        draw_arc(point, 22.0, 0.0, TAU, 48, Color("#e6e2cf"), 2.0, true)
        if is_current:
            draw_circle(point, 7.0, Color("#fff4d5"))

        if font:
            var name := _localized(str(location.get("nameKey", location_id)))
            draw_string(font, Vector2(point.x - 68.0, point.y + 48.0), name, HORIZONTAL_ALIGNMENT_CENTER, 136.0, 14, Color("#f1ead8"))

        if is_current:
            var nodes: Array = location.get("resourceNodes", [])
            var node_states: Dictionary = _world.get("nodes", {})
            for i in range(nodes.size()):
                var node: Dictionary = nodes[i]
                var node_id := str(node.get("id", ""))
                var item_id := str(node.get("itemId", ""))
                var item_name := item_id
                for item in _content.get("items", []):
                    if str(item.get("id", "")) == item_id:
                        item_name = _localized(str(item.get("nameKey", item_id)))
                        break
                var node_state: Dictionary = node_states.get(node_id, {})
                var remaining := int(node_state.get("remaining", 0))
                var node_point := point + Vector2(-54.0 + float(i) * 54.0, 84.0)
                var node_color := Color("#b95f58")
                if item_id.find("herb") >= 0:
                    node_color = Color("#7eaa78")
                elif item_id.find("branch") >= 0:
                    node_color = Color("#b58a5c")
                draw_circle(node_point, 8.0, node_color)
                if font:
                    draw_string(font, node_point + Vector2(-38.0, 24.0), "%s · %s" % [item_name, str(remaining)], HORIZONTAL_ALIGNMENT_CENTER, 76.0, 11, Color("#d4e0d6"))

    if font:
        draw_string(font, Vector2(14.0, 22.0), "КАРТА ЭТЕЛИИ · ТЕСТОВАЯ ЗОНА", HORIZONTAL_ALIGNMENT_LEFT, -1.0, 12, Color("#9db5a9"))
