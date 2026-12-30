# exec

Run an ES module in the app session and get an exported function’s result. Run `meu help js` in a terminal for runtime details, SDK usage, and type declaration paths.

## Typical usage

Check whether the cart is visible. Replace `R.id.cart` with a control ID from your app.

```json
{"script":"export default () => inspect.ui.isVisible(\"R.id.cart\")"}
```

Example `structuredContent` for a visible cart

```json
{"result":true}
```

## Inline source

Export a default function. To reuse the same script for different controls, pass the target in `args`. MEU waits for asynchronous results.

```json
{"script":"export default ({ target }) => inspect.ui.isVisible(target)","args":{"target":"R.id.cart"}}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `script` | Required | Inline ES module source. Omit when using a script file. |
| `args` | Optional | One JSON value passed as a single argument. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.result` | JSON | The exported function’s return value (a boolean here). |

## Script file

Use an absolute path or start with `./` or `../`. Append `#functionName` to select a named export instead of the default.

Use the [test file](../test/write.md) in the MCP server’s working directory.

```json
{"script":"./input-page.test.js#run"}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `script` | Required | ES module path. Relative paths resolve from the MCP startup directory. |
| `args` | Optional | One JSON value passed as a single argument. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.result` | JSON | The exported function’s return value (the test report from run here). |

Each run reloads the entry file. Static imports must use `./` or `../` and a `.js` or `.mjs` extension. Paths resolve relative to the importing file or, for inline source, the caller’s working directory. Dependencies are shared within a session. Reconnect in a new session to load updated dependencies. Dynamic `import()`, bare package names, and Node built-ins cause errors.
