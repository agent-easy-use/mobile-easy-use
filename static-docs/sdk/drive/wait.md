# drive · Wait for conditions

Use `wait` for a single control and `waitUntil` for combined checks or app state. Both check immediately.

## drive.wait {#wait}

Poll a control’s state. IDs and paths resolve on every check.

### Example

```js
const ready = await drive.wait('R.id.api_input_root', 'visible', { timeoutMs: 3000 })
if (!ready.ok) throw new Error(ready.error.message)
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |
| `state` | Required. Choose exists, visible, hidden, focused, or enabled. Hidden requires an existing invisible target. |
| `options.timeoutMs` | Optional finite positive number (default 5000 ms). |
| `options.intervalMs` | Optional finite positive number (default 100 ms). |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `ok` | boolean | Returns {ok: true} when satisfied. |
| `error.code`、`error.message` | string | Error code such as TIMEOUT or INVALID_ARGUMENT and a description. |
| `error.lastCheckError` | optional string | May include the last error thrown by a check before timeout. |

## drive.waitUntil {#waitUntil}

Run a predicate until true, for example until the loading indicator leaves the hierarchy.

### Example

```js
const gone = await drive.waitUntil(async () =>
  !(await inspect.ui.isExisting('R.id.loading_indicator'))
)
if (!gone.ok) throw new Error(gone.error.message)
```

### Parameters

| Parameter | Description |
| --- | --- |
| `predicate` | Required function returning boolean or `Promise<boolean>`. Each check finishes before the next starts. |
| `options.timeoutMs` | Optional finite positive number (default 5000 ms). |
| `options.intervalMs` | Optional finite positive number (default 100 ms). |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `ok` | boolean | Returns {ok: true} when satisfied. |
| `error.code`、`error.message` | string | Error code such as TIMEOUT or INVALID_ARGUMENT and a description. |
| `error.lastCheckError` | optional string | May include the last error thrown by a check before timeout. |

A timeout cannot interrupt a check in progress.

The SDK schedules gestures on the appropriate thread. `waitUntil` invokes your predicate on each poll. Wrap direct native UI reads in `common.runOnMainThread`.
