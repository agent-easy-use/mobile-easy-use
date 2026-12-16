# inspect.source · Watch source locations

## When to use it

Watch a line in the cart refresh code to capture the local count when execution reaches it.

## Example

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
    const click = await drive.click('R.id.refresh')
    if (!click.ok) throw new Error(click.error.message)
    const ready = await drive.wait('R.id.cart_ready', 'visible')
    if (!ready.ok) throw new Error(ready.error.message)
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
| `condition` in definition | Synchronous predicate such as `({ get }) => get('count') > 0`. Use get only inside the current hit callback | Native condition in the current LLDB frame |
| `options.capture` | Map fields to local names or synchronous functions | Map fields to native expression strings |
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
  "ok": true,
  "location": { "status": "bound", "method": "Lcom/example/Cart;.refresh()V" },
  "data": [{
    "hitId": "h1",
    "timestamp": "2026-01-15T09:30:00.000Z",
    "threadId": 1024,
    "threadName": "main",
    "capture": { "quantity": 3 },
    "stack": [{
      "className": "com.example.Cart",
      "methodName": "refresh",
      "sourceFile": "Cart.kt",
      "line": 25
    }]
  }],
  "error": null
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `ok` | boolean | Whether collection or cleanup succeeded. |
| `data` | Record array | Records collected so far, possibly partial on failure. |
| `error` | string or null | Null on success or a failure reason. |
| `location.status` | `'waiting'` or `'bound'` | Optional on Android. waiting means pending binding, e.g. until class loading. bound means installed. |
| `location.method` | string or null | Optional on Android. Check the resolved signature after binding. Null before a match. |

On Android, `bound` with `data: []` means no matching hits yet. iOS omits location. Both platforms report records in data.

### One source hit in data

| Field | Type | Meaning |
| --- | --- | --- |
| `hitId` | string | Hit ID within this watch. |
| `timestamp` | string | Hit timestamp. |
| `threadId`、`threadName` | number, string, or null | Thread ID and name at the hit. |
| `capture` | optional object | Keys from options.capture and values from locals or expressions at the hit. iOS returns JSON values. |
| `stack` | optional frame array | Present when requested and captured. Android frames include className and methodName, iOS frames include function and module. Both may have null sourceFile or line. |

## Notes

Android bound means binding used the APK line table. Verify the method signature and local source revision, since the same line can refer to another statement. On iOS, current() reads JSON snapshots captured at the hit.

### Which Android variables are available?

`get('count')` first looks for visible arguments and locals in the current frame, then an instance field of the same name. Missing debug information, scope, or optimization can prevent access. Check `ok`, `error`, and available records before interpreting missing values as zero.

`get` accepts one name. Compute expressions in synchronous JavaScript, e.g. `({ get }) => get('count') > 0`. Copy fields inside the callback. A native reference allows later access but does not preserve field values at the hit.

### Write iOS capture expressions

Use the language and frame at the hit. These Objective-C and Swift examples use `title` and `items`. Match names and types to the build.

| Source language | Example options.capture |
| --- | --- |
| Objective-C with title as an NSString pointer | `{ hasTitle: 'title != nil', length: '[title length]' }` |
| Swift with items as an array | `{ count: 'items.count', empty: 'items.isEmpty' }` |

LLDB evaluates expressions at the hit. The SDK returns stored values in snapshots. Booleans and strings retain their JSON types. Integers outside the JavaScript safe range become decimal strings. For complex objects the debugger may supply only a summary, so select individual fields in capture. The host connects on demand. Call `inspect.stop(watchId)` when done.
