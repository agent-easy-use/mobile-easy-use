# meu override source

Change variables or return early at a source line.

## Example

Save `result.overrideId` from installation. This example extracts it with `jq`. Remove the override in the same session after testing.

```sh
override_id=$(meu override source --file ./Cart.java --line 42 --values '{"count":0}' | jq -er '.result.overrideId')
# Trigger the line and verify the override
meu override remove "$override_id"
```

On Android, return early when execution reaches the line.

```sh
meu override source --file ./Cart.java --line 42 --early-return-js 'export default () => undefined'
```

On iOS, expressions run in the current frame. This example returns early only when `count > 0`.

```sh
meu override source --file ./Cart.m --line 42 --early-return 'price + 1' --condition 'count > 0'
```

## Parameters

[Callback modules](../exec.md#callback-modules) accept synchronous inline modules such as `export default () => true`, or paths such as `./hooks.js` and `./hooks.js#functionName`.

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--file` | Required | Local source path matching the current build. |
| `--line` | Required | One-based source line number. |
| `--values` | Conditionally required | Map variable names to replacement values as JSON text in the shell. Specify assignments, an early return, or both. |
| `--value-js` | Optional | Android callback module. A zero-argument function supplies the variable map once at installation. Excludes `values`. |
| `--early-return` | Conditionally required | Early return value as Android JSON text or an iOS native expression. |
| `--early-return-js` | Optional | Android callback module invoked after assignments on hit. Use `get` to compute the return value from locals. Excludes `early-return`. |
| `--condition` | Optional | Android callback module such as `export default ({ get }) => get("count") > 0` or iOS LLDB expression such as `count > 0`. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `result.overrideId` | string | New override ID on installation. Removal returns the same ID. |

Both platforms accept text for `early-return`. Android parses JSON and uses synchronous JavaScript predicates for conditions. iOS evaluates native expressions in the current frame for both values and conditions.
