# MCP

MCP agents call MEU over stdio. Complete [installation](../index.md#quick-start) and ensure the agent can find `mobile-easy-use`.

- [Configure a client](./setup.md)
- [Reuse a session](./shared-session.md)

On the computer running MEU, use `meu help device` for device setup, `meu help target` for UI selectors, and `meu help js` for scripting and type declarations.

## Tool index

| Tool | When to use it | Success fields |
| --- | --- | --- |
| [session.connect, session.list, session.close](./session.md) | Connect, find sessions, or disconnect | `sessionId`, `sessions`, or `closed` |
| [Five drive tools](./drive.md) | Tap, type, scroll, or wait | `isError: false`, `structuredContent: {}` |
| [Inspect tools](./inspect.md) | Read the UI or watch logs, methods, and source lines | UI `result`, `watchId`, or snapshot |
| [Five override tools](./override.md) | Install, list, or remove overrides | `overrideId` or `overrides` |
| [exec](./exec.md) | Run an exported function or inline source | `result` |

Read returned data in `structuredContent`. Examples show the `arguments` for `tools/call` unless labeled as responses. Here are the complete request parameters for listing sessions.

```json
{"name":"session.list","arguments":{}}
```

Schema violations return JSON-RPC error `-32602`. Tool failures usually return `isError: true` and `structuredContent`. Call `tools/list` for current schemas.
