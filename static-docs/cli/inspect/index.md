# meu inspect

Read the current UI or start a watch to record subsequent logs, method calls, and source line hits.

For in-app scripts, see [SDK · inspect](../../sdk/inspect/).

## Typical usage

Read UI state, hierarchy, layout, or screenshots.

```sh
meu inspect ui visible --target R.id.api_input_root
```

## Watches

| Command | Purpose |
| --- | --- |
| [ui](./ui.md) | Read UI state, hierarchy, layout, or screenshots. |
| [log](./log.md) | Collect new logs by tag. |
| [method](./method.md) | Record calls to a method. |
| [source](./source.md) | Capture source line hits and local values. |

## Read records and stop a watch

`ui` returns the current result immediately. For ongoing `log`, `method`, and `source` watches, save `result.watchId`. Start the log watch before triggering the action.

```sh
watch_id=$(meu inspect log --tag MEU.ApiDemo | jq -er '.result.watchId')
# Trigger an action that logs with this tag
meu inspect current "$watch_id"
meu inspect stop "$watch_id"
```

Use `current` at any time to read all records so far without interrupting collection. Use `stop` to get the final snapshot and release the watch. Both return records in `result.data`.

## Sessions and results

Use `--port` to select the service (default 48484). Specify `--session` unless exactly one session is ready.

Each subcommand documents the `result` of a successful response. On failure, check the top-level `ok` and `error`.
