# meu drive click

Tap a control or screen position.

## Example

```sh
meu drive click --target R.id.api_menu_input
```

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--target` | Required | Control ID, lookup path, or screen coordinates. See [Locating elements](../../intro/element.md). |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `result.ok` | boolean | True on success. |
| `result.action` | string | Gesture type, `click`. |

Use an Android ID such as `R.id.search_button` or an iOS accessibility identifier. You can also pass a lookup path such as `["id::R.id.search_panel","text::Search"]` or nonnegative coordinates such as `{"x":180,"y":320}`. Android uses physical pixels and iOS uses points. Single-quote JSON paths and coordinates in the shell. For the literal ID `[search]`, pass `--target '"[search]"'`.
