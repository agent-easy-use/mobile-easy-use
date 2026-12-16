# meu drive long-press

Press and hold a control or position.

## Example

```sh
meu drive long-press --target '{"x":180,"y":320}'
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
| `result.action` | string | Gesture type, `longPress`. |
