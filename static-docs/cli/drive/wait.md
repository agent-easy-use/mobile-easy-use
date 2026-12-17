# meu drive wait

Use `meu drive wait` for a single control and a predefined state such as existence or visibility. For multiple checks or app-specific conditions, use [drive.waitUntil](../../sdk/drive/wait.md#waitUntil) in a script and run it with [meu exec](../exec.md).

## Example

```sh
meu drive wait --target R.id.api_input_root --state visible
```

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--target` | Required | Control ID or path, resolved again on each check. See [Locating elements](../../intro/element.md). |
| `--state` | Required | Condition (exists, visible, hidden, focused, or enabled). |
| `--timeout-ms` | Optional | Timeout for both the CLI response and the device check, in positive integer milliseconds (default 5000). |
| `--interval-ms` | Optional | Polling interval in positive integer milliseconds (default 100). |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

On success, `ok` is true and `result` is null. On failure, read the code and message in `error`.

If the CLI times out first, the device may still be waiting.
