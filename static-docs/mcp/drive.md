# drive

Perform gestures, type, or wait for a control. Call `session.connect` first.

For scripts, see [SDK · drive](../sdk/drive/).

## Typical usage

Use `drive.click` to open search. Substitute your own control IDs.

```json
{"target":"R.id.open_search"}
```

Then call `drive.wait` to confirm the search field is visible.

```json
{"target":"R.id.search_field","state":"visible"}
```

## Available tools

[drive.click](#click) · [drive.longPress](#long-press) · [drive.input](#input) · [drive.scroll](#scroll) · [drive.wait](#wait)

All tools accept an integer `port` to select the service. Specify `session` unless exactly one session is ready.

Read results from `structuredContent.result`. On failure, check `isError` and `structuredContent`.

## drive.click {#click}

Tap a control or screen position.

```json
{"target":"R.id.open_search"}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `target` | Required | Control ID, path, or coordinates. See [Locating elements](../intro/element.md). |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |
| `port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.result.ok` | boolean | True on success. |
| `structuredContent.result.action` | string | Gesture type, `click`. |

Use Android IDs such as `R.id.search_button` or iOS accessibility identifiers. Pass paths as JSON arrays such as `["id::R.id.search_panel","text::Search"]` and nonnegative coordinates as objects such as `{"x":180,"y":320}`. Android uses physical pixels and iOS uses points.

## drive.longPress {#long-press}

Press and hold a control or position.

```json
{"target":{"x":180,"y":320}}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `target` | Required | Control ID, path, or coordinates. See [Locating elements](../intro/element.md). |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |
| `port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.result.ok` | boolean | True on success. |
| `structuredContent.result.action` | string | Gesture type, `longPress`. |

## drive.input {#input}

Replaces existing text. Use `"text":""` to clear the field.

```json
{"target":"R.id.search_input","text":"Mobile Easy Use"}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `target` | Required | Control ID, path, or coordinates. See [Locating elements](../intro/element.md). |
| `text` | Required | Text to enter. Replaces existing text. Pass an empty string to clear the field. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |
| `port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.result.ok` | boolean | True on success. |
| `structuredContent.result.action` | string | Gesture type, `input`. |
| `structuredContent.result.textLength` | number | Length of the input text. |

## drive.scroll {#scroll}

Swipe within the target area.

```json
{"target":{"x":180,"y":320},"direction":"up"}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `target` | Required | Control ID, path, or coordinates. See [Locating elements](../intro/element.md). |
| `direction` | Required | Swipe direction. Use `up` to reveal items farther down a typical list. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |
| `port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.result.ok` | boolean | True on success. |
| `structuredContent.result.action` | string | Gesture type, `scroll`. |
| `structuredContent.result.direction` | string | Direction of finger movement. |
| `structuredContent.result.startX` | number | Starting x coordinate. |
| `structuredContent.result.startY` | number | Starting y coordinate. |
| `structuredContent.result.endX` | number | Ending x coordinate. |
| `structuredContent.result.endY` | number | Ending y coordinate. |

## drive.wait {#wait}

Wait for a control to reach a given state.

```json
{"target":"R.id.api_input_root","state":"visible"}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `target` | Required | Control ID or path resolved on each check. See [Locating elements](../intro/element.md). |
| `state` | Required | Use `exists` for presence, `visible` for visibility, `hidden` for an existing but invisible control, `focused` for focus, and `enabled` for availability. |
| `timeout-ms` | Optional | Timeout for both the service response and device check, in positive integer milliseconds (default 5000). |
| `interval-ms` | Optional | Polling interval in positive integer milliseconds (default 100). |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |
| `port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.result.ok` | boolean | True on success. |

The device may still be waiting when the tool times out.
