# meu drive scroll

Swipe within the target area.

## Example

```sh
meu drive scroll --target '{"x":180,"y":320}' --direction up
```

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--target` | Required | Control ID, lookup path, or screen coordinates. See [Locating elements](../../intro/element.md). |
| `--direction` | Required | Swipe direction (up, down, left, or right). |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `result.ok` | boolean | True on success. |
| `result.action` | string | Gesture type, `scroll`. |
| `result.direction` | string | Direction of finger movement. |
| `result.startX` | number | Starting x coordinate. |
| `result.startY` | number | Starting y coordinate. |
| `result.endX` | number | Ending x coordinate. |
| `result.endY` | number | Ending y coordinate. |
