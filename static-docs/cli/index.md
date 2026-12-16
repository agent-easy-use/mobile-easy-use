# CLI

Run `meu --help` to list commands. Start by [connecting to your app](./session/connect.md), then use [drive](./drive/) to interact with the UI and [inspect](./inspect/) to check results.

| Command | Purpose |
| --- | --- |
| [session](./session/) | Connect to an app, list sessions, or close a session |
| [drive](./drive/) | Tap, type, scroll, and wait |
| [inspect](./inspect/) | Check UI state and read watch data |
| [override](./override/) | Manage temporary overrides in the current session |
| [exec](./exec.md) | Run JavaScript files or inline source |
| [test](../test/run.md) | Connect, run tests, and close the session |

The test command prints a one-line summary. Other operations write JSON to stdout. Check `ok` first, then read `result` or `error`. If multiple sessions exist, specify `--session <sessionId>` for app operations.
