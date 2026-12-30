# meu override

Set temporary test conditions in a development build. Save the override ID and remove it in the same session after testing. Replace sample methods, classes, and source locations with your own.

For in-app scripts, see [SDK · override](../../sdk/override/).

## Typical usage

Make `getCount()` return zero to test the empty cart on Android. Replace the class and method with your own.

```sh
meu override method --class com.example.Cart --method getCount --argument-types '[]' --return 0
```

Example response

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

Refresh the cart and check that the empty state appears. Remove the override in the same session using the ID you received, even if the check fails.

```sh
meu override remove ov-m5h2td00-a6k9rs-1
```

Successful removal returns `{"ok":true}`.

## Override types

| Command | Purpose |
| --- | --- |
| [method](./method.md) | Temporarily replace a method’s return value. |
| [field](./field.md) | Set an Android static field. |
| [source](./source.md) | Change locals at a source line. Android also supports early return. |

## List and remove overrides

If you lost the ID, find the target in the `overrides` array and use its `overrideId` with `meu override remove`.

```sh
meu override list
```

## Sessions and results

Specify `--session` unless exactly one session is ready.

On a nonzero exit, read `error.code` and `error.message`.
