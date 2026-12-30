# inspect.source · Watch source locations

## When to use it

Watch a line in the cart refresh code to capture the local count when execution reaches it.

## Example

### Start a watch

```js
const watchId = await inspect.source.watch({ file: '/project/Cart.kt', line: 25 }, { capture: { quantity: 'count' } })
```

### Complete script with cleanup

Android example. Replace the local path, line, variable, and control with your own.

```js
export default async function() {
  // Android
  const watchId = await inspect.source.watch(
    { file: '/project/Cart.kt', line: 25 },
    { capture: { quantity: 'count' }, stack: 2 }
  )
  let snapshot
  try {
    await drive.click('R.id.refresh')
    await drive.wait('R.id.cart_ready', 'visible')
  } finally {
    snapshot = await inspect.stop(watchId)
  }
  return snapshot
}
```

## Parameters

| Parameter | Android | iOS |
| --- | --- | --- |
| `definition` | file、line | file and line, or SDK form `{kind: 'address', address}` |
| `condition` in definition | Synchronous predicate such as `({ get }) => get('count') > 0`. Use get only inside the current hit callback | Synchronous predicate using the same `get` callback |
| `options.capture` | Map fields to local names or synchronous functions | Map fields to local names or synchronous functions |
| `options.stack` | 0–2147483647, default 0 | 0–256, default 0 |

## Return value

### watch returns a watchId

`const watchId = await inspect.source.watch(definition, options)` returns a session-scoped string ID. The promise rejects on installation failure. The example returns the final snapshot from `inspect.stop(watchId)`.

| Member | Type | Usage |
| --- | --- | --- |
| `inspect.current(watchId)` | Promise resolving to a snapshot | Read cumulative records and continue collecting. |
| `inspect.stop(watchId)` | Promise resolving to a snapshot | Stop and read the final records. |

### current and stop return snapshots

This Android snapshot corresponds to `{ quantity: 'count' }`. Read the local count at the hit from `data[0].capture.quantity`.

```json
{
  "location": {
    "status": "bound",
    "method": "Lcom/example/Cart;.refresh()V"
  },
  "data": [
    {
      "timestamp": "2026-12-17T10:00:00.123Z",
      "threadId": 12345,
      "threadName": "main",
      "capture": {
        "quantity": 3
      },
      "stack": [
        {
          "className": "com.example.Cart",
          "methodName": "refresh",
          "fileName": "Cart.kt",
          "lineNumber": 25
        }
      ]
    }
  ]
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `data` | Record array | Records collected so far, possibly partial on failure. |
| `error` | string | Only present on failure. The data array may still contain partial records. |
| `location.status` | `'waiting'` or `'bound'` | iOS watches bind immediately. waiting means pending binding, e.g. until class loading. bound means installed. |
| `location.method` | string or null | Bound method, or null if unavailable. |

On Android, `bound` with `data: []` means no matching hits yet. Both platforms report records in data.

### One source hit in data

Without capture or stack options, each hit still records the time and thread. Use `data.length` to count recorded hits.

| Field | Type | Meaning |
| --- | --- | --- |
| `timestamp` | string | Breakpoint hit time in ISO 8601 format. |
| `threadId` | number | Thread ID. |
| `threadName` | string or null | Thread name, or null if unavailable. |
| `capture` | optional object | Keys from options.capture and values from locals or expressions at the hit. iOS returns JSON values. |
| `stack` | optional frame array | Present when requested and captured. Android frames include className and methodName, iOS frames include function and module. Both use `fileName` and `lineNumber` (null when unavailable). |

## Notes

Android bound means binding used the APK line table. Verify the method signature and local source revision, since the same line can refer to another statement.

### Which Android variables are available?

`get('count')` first looks for visible arguments and locals in the current frame, then an instance field of the same name. Missing debug information, scope, or optimization can prevent access. Check `error` and available records before interpreting missing values as zero.

`get` accepts one name. Compute expressions in synchronous JavaScript, e.g. `({ get }) => get('count') > 0`. Copy fields inside the callback. A native reference allows later access but does not preserve field values at the hit.

### Observing iOS source

On arm64 devices and simulators, choose an executable line after initialization. Address-only watches provide hits and stacks without named locals.

`get` reads visible, recoverable arguments, locals and closure captures. You can read common numbers, booleans, strings, their single Swift optionals (nil becomes `null`) and recognized Objective-C objects. A readable variable may have no writable location. Optimized-out variables and unsupported Swift types produce snapshot errors. Use synchronous JavaScript for computed fields, e.g. `{ total: ({ get }) => get('price') * 2 }`.
