# meu session

Connect to an app with MEU integrated and reuse the session for subsequent calls.

## Typical usage

List sessions on the current service to find the ID for later operations.

```sh
meu session list
```

## Subcommands

| Subcommand | Purpose |
| --- | --- |
| [connect](./connect.md) | Connect or reuse an existing connection |
| [list](./list.md) | List session states and IDs |
| [close](./close.md) | Close a session and release resources |

Use `--port` to select the service (default 48484).

Each subcommand documents the `result` of a successful response. On failure, check the top-level `ok` and `error`.
