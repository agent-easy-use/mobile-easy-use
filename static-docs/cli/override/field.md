# meu override field

Writes an Android static field once. The app can still change it. Removal restores the original value, discarding intervening updates.

For Android instance fields and writable iOS Objective-C instance properties, use the SDK via `meu exec`. See [override.field](../../sdk/override/field.md).

## Example

Set the Android cart limit to five items. Replace the class and field with your own.

```sh
meu override field --class com.example.CartSettings --field itemLimit --value 5
```

Example response

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

Try adding a sixth item. Remove the override in the same session using the ID you received, even if the check fails.

```sh
meu override remove ov-m5h2td00-a6k9rs-1
```

Successful removal returns `{"ok":true}`.

## Parameters

[Callback modules](../exec.md#callback-modules) accept synchronous inline modules such as `export default () => true`, or paths such as `./hooks.js` and `./hooks.js#functionName`.

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--class` | Required | Fully qualified Java class declaring the field. |
| `--field` | Required | Android static field name. |
| `--value` | Exactly one | Fixed field value as JSON text in the shell. Excludes value-js. |
| `--value-js` | Exactly one | Android callback module. Its zero-argument function runs once at installation to supply the static field value. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `overrideId` | string | New override ID on installation. |
