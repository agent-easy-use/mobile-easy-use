# exec

Run an ES module in the app session and get an exported function’s result. Call `help` with `{"topic":"js"}` for runtime details, SDK usage, and type declaration paths.

## Typical usage

Pass 41 to the script and read the result.

```json
{"script":"export default function(args) { return args.value + 1 }","args":{"value":41}}
```

## Usage

Pass arguments directly without `action`. Choose either [inline source](#inline-source) or a [script file](#script-file).

## Inline source

Use `export default` to export a function. For async functions, `exec` waits for completion.

```json
{"script":"export default function(args) { return args.value + 1 }","args":{"value":41}}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `script` | Required | Inline ES module source. Omit when using a script file. |
| `args` | Optional | One JSON value passed as a single argument. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |
| `port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.result` | JSON | The exported function’s return value (42 here). |

## Script file

Use an absolute path or start with `./` or `../`. Append `#functionName` to select a named export instead of the default.

```json
{"script":"./input-page.test.js#run"}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `script` | Required | ES module path. Relative paths resolve from the MCP startup directory. |
| `args` | Optional | One JSON value passed as a single argument. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |
| `port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.result` | JSON | The exported function’s return value (the test report from run here). |

Each run reloads the entry file. Static imports must use `./` or `../` and a `.js` or `.mjs` extension. Paths resolve relative to the importing file or, for inline source, the caller’s working directory. Dependencies are shared within a session. Reconnect in a new session to load updated dependencies. Dynamic `import()`, bare package names, and Node built-ins cause errors.
