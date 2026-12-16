# meu inspect source

Capture source line hits and local values.

## Example

Save `result.watchId` from the initial response. The example extracts it with `jq`. Run subsequent commands in the same session.

```sh
watch_id=$(meu inspect source --file ./Cart.java --line 42 --capture '{"quantity":"count"}' | jq -er '.result.watchId')
# Trigger the target line in the app
meu inspect current "$watch_id"
meu inspect stop "$watch_id"
```

Call `current` repeatedly for cumulative snapshots. Call `stop` to get the final snapshot and release the ID.

## Parameters

[Callback modules](../exec.md#callback-modules) accept synchronous inline modules such as `export default () => true`, or paths such as `./hooks.js` and `./hooks.js#functionName`.

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--file` | Required | Local source path matching the current build. |
| `--line` | Required | One-based source line number. |
| `--condition` | Optional | Android callback module such as `export default ({ get }) => get("count") > 0` or iOS LLDB expression such as `count > 0`. |
| `--stack` | Optional | Stack depth to capture (nonnegative integer, default 0). |
| `--capture` | At most one | JSON object mapping output fields to Android local names or iOS expressions. Pass JSON text in the shell. |
| `--capture-js` | At most one | Android callback module. A zero-argument function returns a capture map at installation. Each entry is a local name or synchronous function evaluated on hit. Excludes `capture`. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `result.watchId` | string | Watch ID valid only in the session that created it. |

`current` and `stop` return snapshots with the same structure.

| Field | Type | Description |
| --- | --- | --- |
| `result.ok` | boolean | Whether collection succeeded. |
| `result.data` | array | Cumulative records. May contain partial data on failure. |
| `result.error` | string / null | Failure reason, or null on success. |

## Debug symbols for iOS builds

LLDB usually finds local Xcode symbols automatically. For CI builds, configure a dSYM bundle or DWARF file matching the installed build UUID in the project’s `.meu/config.json`. This also applies to `override.source`.

```json
{
  "ios": {
    "debugger": {
      "dsymPaths": ["./symbols/App.app.dSYM"]
    }
  }
}
```

Relative paths resolve from the configuration directory, so this example uses `.meu/symbols/App.app.dSYM` in the project. Omit the array or leave it empty for standard LLDB discovery.
