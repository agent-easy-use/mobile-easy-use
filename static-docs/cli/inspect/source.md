# meu inspect source

Choose an executable line after the variable is initialized. Each hit records the time and thread. You can also capture local variables and the call stack.

## Example

Suppose refreshing the cart uses `price` at line 42 of `Cart.swift`. Substitute a file, line and variable from your app.

```sh
meu inspect source --file ./Cart.swift --line 42 --capture '{"price":"price"}'
```

The command returns a `watchId`. Here is an example response.

```json
{"watchId":"watch-m5h2td00-a6k9rs-1"}
```

Refresh the cart in the app. Use the ID you received to stop the watch and read the results.

```sh
meu inspect stop watch-m5h2td00-a6k9rs-1
```

In this excerpt, `data[0].capture.price` shows the price was `59` on the first hit.

```json
{"data":[{"capture":{"price":59}}]}
```

To read cumulative records and keep watching, run `meu inspect current <watchId>` before stopping.

## Parameters

[Callback modules](../exec.md#callback-modules) accept synchronous inline modules such as `export default () => true`, or paths such as `./hooks.js` and `./hooks.js#functionName`.

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--file` | Required | Local source path matching the current build. |
| `--line` | Required | One-based source line number. |
| `--condition-js` | Optional | Return a boolean synchronously, e.g. `export default ({ get }) => get("price") > 0`. |
| `--stack` | Optional | Stack depth to capture (nonnegative integer, default 0, maximum 256 on iOS). |
| `--capture` | At most one | JSON object mapping output fields to local variable names. Pass JSON text in the shell. |
| `--capture-js` | At most one | Callback module. A zero-argument function returns a capture map at installation. Each entry is a local name or synchronous function evaluated on hit. Excludes `capture`. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `watchId` | string | Watch ID valid only in the session that created it. |

`current` and `stop` return snapshots with the same structure.

| Field | Type | Description |
| --- | --- | --- |
| `data` | array | Cumulative records. May contain partial data on failure. |
| `error` | object | On capture failure, `code` is `CAPTURE_FAILED` and `message` explains why. The command keeps partial `data` and exits with 1. |
| `location.status` | string | `bound` means the watch is ready. On Android, `waiting` means it has yet to bind. |
| `location.method` | string or null | Method at the watched location, when available. |
