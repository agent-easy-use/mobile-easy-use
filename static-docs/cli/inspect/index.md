# meu inspect

Read the current UI or start a watch to record subsequent logs, method calls, and source line hits.

For in-app scripts, see [SDK · inspect](../../sdk/inspect/).

## Typical usage

Read UI state, hierarchy, layout, style, or screenshots.

```sh
meu inspect ui visible --target R.id.api_input_root
```

A visible control returns `{"visible":true}`.

## Watches

| Command | Purpose |
| --- | --- |
| [ui](./ui.md) | Read UI state, hierarchy, layout, style, or screenshots. |
| [log](./log.md) | Collect new logs by tag. |
| [method](./method.md) | Record calls to a method. |
| [source](./source.md) | Capture source line hits and local values. |

## Read records and stop a watch

Start watching before the app logs a message tagged `Checkout`.

```sh
meu inspect log --tag Checkout
```

Example response

```json
{"watchId":"watch-m5h2td00-a6k9rs-1"}
```

Start checkout, then stop the watch in the same session using the ID you received.

```sh
meu inspect stop watch-m5h2td00-a6k9rs-1
```

An excerpt from the final snapshot

```json
{"data":[{"tag":"Checkout","level":"d","message":"started"}]}
```

To check progress without stopping, run `meu inspect current watch-m5h2td00-a6k9rs-1` with your own ID before `stop`.

## Sessions and results

Specify `--session` unless exactly one session is ready.

On a nonzero exit, read `error.code` and `error.message`.
