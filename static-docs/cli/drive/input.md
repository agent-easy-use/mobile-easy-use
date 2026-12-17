# meu drive input

Enter text in a control.

## Example

```sh
meu drive input --target R.id.search_input --text 'Mobile Easy Use'
```

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--target` | Required | Control ID, lookup path, or screen coordinates. See [Locating elements](../../intro/element.md). |
| `--text` | Required | Text to enter. Replaces existing text. Pass an empty string to clear the field. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

On success, `ok` is true and `result` is null. On failure, read the code and message in `error`.
