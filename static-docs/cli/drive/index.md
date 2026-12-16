# meu drive

Perform gestures, enter text, or wait for a control to reach a given state. Connect first with `meu session connect`.

For in-app scripts, see [SDK · drive](../../sdk/drive/).

## Typical usage

Open search and wait for the input field to appear. Replace the sample IDs with those from your app.

```sh
meu drive click --target R.id.open_search
meu drive wait --target R.id.search_field --state visible
```

## Subcommands

| Command | Purpose |
| --- | --- |
| [click](./click.md) | Open search and wait for the input field to appear. Replace the sample IDs with those from your app. |
| [long-press](./long-press.md) | Press and hold a control or position. |
| [input](./input.md) | Enter text in a control. |
| [scroll](./scroll.md) | Swipe within the target area. |
| [wait](./wait.md) | Wait for a control to reach a given state. |

Use `--port` to select the service (default 48484). Specify `--session` unless exactly one session is ready.

Each subcommand documents the `result` of a successful response. On failure, check the top-level `ok` and `error`.
