# MCP

MCP agents call MEU over stdio. Complete [installation](../index.md#before-you-start) and ensure the agent can find `mobile-easy-use`.

- [Configure a client](./setup.md)
- [Reuse a session](./shared-session.md)

## Tool index

| Tool | When to use it | Success fields |
| --- | --- | --- |
| [session.connect、session.list、session.close](./session.md) | Connect, find sessions, or disconnect | `sessionId`, `sessions`, or `closed` |
| [Five drive tools](./drive.md) | Tap, type, scroll, or wait | `result` |
| [Inspect tools](./inspect.md) | Read the UI or watch logs, methods, and source lines | UI `result`, `watchId`, or snapshot |
| [Five override tools](./override.md) | Install, list, or remove overrides | `overrideId` or `overrides` |
| [exec](./exec.md) | Run an exported function or inline source | `result` |

All fields are in `structuredContent`. JSON examples on tool pages show the `arguments` object for `tools/call`. Here are the complete request parameters for listing sessions.

```json
{"name":"session.list","arguments":{}}
```

All tools except `help` accept an optional integer `port` (1–65535), defaulting to the service port selected at MCP startup. Schema violations return JSON-RPC error `-32602`. Tool failures usually return `isError: true` and `structuredContent`. Call `tools/list` for current schemas.
