# meu override field

Writes an Android static field once. The app can still change it. Removal restores the original value, discarding intervening updates.

For Android instance fields and writable iOS Objective-C instance properties, use the SDK via `meu exec`. See [override.field](../../sdk/override/field.md).

## Example

Save `result.overrideId` from installation. This example extracts it with `jq`. Remove the override in the same session after testing.

```sh
override_id=$(meu override field --class com.example.CartSettings --field itemLimit --value 5 | jq -er '.result.overrideId')
# Check the app behavior when it reads the field
meu override remove "$override_id"
```

## Parameters

[Callback modules](../exec.md#callback-modules) accept synchronous inline modules such as `export default () => true`, or paths such as `./hooks.js` and `./hooks.js#functionName`.

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--class` | Required | Fully qualified Java class declaring the field. |
| `--field` | Required | Android static field name. |
| `--value` | Exactly one | Fixed field value as JSON text in the shell. Excludes value-js. |
| `--value-js` | Exactly one | Android callback module. Its zero-argument function runs once at installation to supply the static field value. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `result.overrideId` | string | New override ID on installation. Removal returns the same ID. |
