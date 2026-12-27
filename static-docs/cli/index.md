# CLI

Run `meu --help` to list commands. Start by [connecting to your app](./session/connect.md), then use [drive](./drive/) to interact with the UI and [inspect](./inspect/) to check results.

| Command | Purpose |
| --- | --- |
| [help device](../intro/device.md) | Prepare a simulator, USB device or wireless device |
| [session](./session/) | Connect to an app, list sessions, or close a session |
| [drive](./drive/) | Tap, type, scroll, and wait |
| [inspect](./inspect/) | Check UI state and read watch data |
| [override](./override/) | Manage temporary overrides in the current session |
| [exec](./exec.md) | Run JavaScript files or inline source |
| [test](../test/run.md) | Run a test file or directory in one app session |

With multiple sessions, select one with `--session <sessionId>`.

The CLI and MCP share a local server. `meu server status` checks it without making changes. `meu server start` starts the server or reuses a compatible one.

If you see `INCOMPATIBLE_SERVER`, check with other clients before running `meu server restart`. Manual restart and `meu server stop` close all sessions.

## Reading command output

`meu test` prints a one-line summary. Other operations write one JSON object to stdout. Check the exit code first. A successful command exits with 0 and a failed command exits with 1.

- `drive click` and `override remove` return `{"ok":true}` on success.
- `inspect ui visible` returns `{"visible":true}` or `{"visible":false}`. Both indicate a successful query.
- `session list` and `override list` return arrays under `sessions` and `overrides`, respectively.
- `exec` puts the script’s return value in `result`, so scripts can safely return an `error` field.

On failure, read `error.code` and `error.message`. For example, an unknown command returns `{"error":{"code":"INVALID_ARGUMENT","message":"Unknown command: --verion"}}`.

When migrating from CLI 1.1.0, update paths such as `.result.watchId` to `.watchId` and use the exit code to check for success.
