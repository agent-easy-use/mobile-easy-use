# meu override

Set temporary test conditions in a development build. Save the override ID and remove it in the same session after testing. Replace sample methods, classes, and source locations with your own.

For in-app scripts, see [SDK · override](../../sdk/override/).

## Typical usage

Temporarily replace a method’s return value.

```sh
meu override method --class com.example.Cart --method getCount --argument-types '[]' --return 0
```

## Override types

| Command | Purpose |
| --- | --- |
| [method](./method.md) | Temporarily replace a method’s return value. |
| [field](./field.md) | Set an Android static field. |
| [source](./source.md) | Change variables or return early at a source line. |

## List and remove overrides

Save `result.overrideId` after installation. Use `meu override list` to see the current session’s overrides and targets.

```sh
override_id=$(meu override method --class com.example.Cart --method getCount --argument-types '[]' --return 0 | jq -er '.result.overrideId')
# Check how the app handles zero items
meu override remove "$override_id"
```

Use `remove` in the original session after testing. On success, `result.overrideId` identifies the removed override.

## Sessions and results

Use `--port` to select the service (default 48484). Specify `--session` unless exactly one session is ready.

Each subcommand documents the `result` of a successful response. On failure, check the top-level `ok` and `error`.
