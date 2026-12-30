# meu exec

Run an ES module in the app session and get the result of an exported function. Run `meu help js` for runtime details, SDK usage, and type declaration paths.

## Typical usage

Check whether the cart is visible. Replace `R.id.cart` with a control ID from your app.

```sh
meu exec 'export default () => inspect.ui.isVisible("R.id.cart")'
```

Example response for a visible cart

```json
{"result":true}
```

## Inline source

Export a default function. To reuse the same script for different controls, pass the target in `--args`. MEU waits for asynchronous results.

```sh
meu exec 'export default ({ target }) => inspect.ui.isVisible(target)' --args '{"target":"R.id.cart"}'
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `<script>` | Required | Inline ES module source. Omit when using a script file. |
| `--args` | Optional | One JSON value passed as a single argument. Use JSON text in the shell. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `result` | JSON | The exported function’s return value (a boolean here). |

## Script file

Use an absolute path or start with `./` or `../`. Append `#functionName` to select a named export instead of the default.

Use the [test file](../test/write.md) from its directory.

```sh
meu exec ./input-page.test.js#run
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `<file>` (positional) | Required | ES module path relative to the CLI working directory or absolute. |
| `--args` | Optional | One JSON value passed as a single argument. Use JSON text in the shell. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `result` | JSON | The exported function’s return value (the test report from run here). |

Each run reloads the entry file. Static imports must use `./` or `../` and a `.js` or `.mjs` extension. Paths resolve relative to the importing file or, for inline source, the caller’s working directory. Dependencies are shared within a session. Reconnect in a new session to load updated dependencies. Dynamic `import()`, bare package names, and Node built-ins cause errors.

## Callback modules

CLI `--xxx-js` options and MCP `xxx-js` fields accept ES module source or a module path. Inline modules must use `export default` with a synchronous function. Files can use the default export or a named export selected with `#name`. Source conditions use the same syntax on Android and iOS.

Save this function in `hooks.js` in the current directory.

```js
export function captureCount() {
  return { quantity: 'count' }
}
```

Choose one of the following commands. Both capture `count` as `quantity`. To use the file above, run

```sh
meu inspect source --file ./Cart.java --line 42 --capture-js './hooks.js#captureCount'
```

Or supply the callback inline.

```sh
meu inspect source --file ./Cart.java --line 42 --capture-js 'export default () => ({ quantity: "count" })'
```

Trigger the action, then [stop the watch](./inspect/source.md) with the returned `watchId`.

Relative paths resolve from the CLI working directory or the MCP service startup directory. Entry modules can statically import relative `.js` or `.mjs` files. Each callback parameter loads its own entry, so two parameters referencing the same file have independent entry variables. Installed callbacks retain entry state across hits and share imported dependencies within the session.
