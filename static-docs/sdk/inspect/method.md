# inspect.method · Watch method calls

## When to use it

Watch getCount during a cart refresh to see whether it ran, what it returned, and how long it took.

## Example

Android example. Replace the class, method, and control with your own.

```js
export default async function() {
  const watchId = await inspect.method.watch(
    { className: 'com.example.Cart', method: 'getCount', argumentTypes: [] },
    { leave: ({ result }) => ({ count: Number(result) }), stack: 2 }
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
| `definition` | className and method, with optional argumentTypes for overloads | className and selector such as `'- count'` or `'+ sharedCart'` |
| `definition.filter` | Filter synchronously on original arguments | Filter synchronously on native ABI arguments |
| `options.enter / leave` | Callbacks receive receiver and args, plus result and exception on exit | ObjC receiver, native ABI args and result, undefined exception |
| `options.stack` | Optional frame count, default 0 | Same as Android |

## Return value

### watch returns a watchId

`const watchId = await inspect.method.watch(definition, options)` returns a session-scoped string ID. The promise rejects on installation failure. The example returns the final snapshot from `inspect.stop(watchId)`.

| Member | Type | Usage |
| --- | --- | --- |
| `inspect.current(watchId)` | Promise resolving to a snapshot | Read cumulative records and continue collecting. |
| `inspect.stop(watchId)` | Promise resolving to a snapshot | Stop and read the final records. |

### current and stop return snapshots

In this Android snapshot, the method returned normally. The `leave` callback saved the return value as `count`, so `data[0].leave.count` contains 3.

```json
{
  "ok": true,
  "data": [{
    "callId": 1,
    "timestamp": "2026-01-15T09:30:00.000Z",
    "threadId": 1024,
    "threadName": "main",
    "status": "returned",
    "durationMs": 1.4,
    "leave": { "count": 3 },
    "stack": [{
      "className": "com.example.Cart",
      "methodName": "getCount",
      "signature": "Lcom/example/Cart;,getCount,()I",
      "fileName": "Cart.kt",
      "lineNumber": 25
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

### One method call in data

| Field | Type | Meaning |
| --- | --- | --- |
| `callId` | number | Call ID within this watch. Use it to correlate snapshots. |
| `timestamp` | string | Method entry timestamp. |
| `threadId`、`threadName` | number, string, or null | Calling thread ID and name. |
| `status` | string | running indicates an active call, returned a completed call, and threw an Android exception from the original method. |
| `durationMs` | number or null | Duration in milliseconds, null while running or unavailable. |
| `enter`、`leave` | optional object | Named fields returned by the callback. Explicitly extract arguments or results in the callback. |
| `stack` | optional frame array | Present when requested and captured. Android includes class, method, and signature. iOS includes address, module, and symbol. Source file or line may be null. |

A successful `data: []` means no matching calls yet. Later snapshots may show the same callId changing from running to returned. A final snapshot may still include running calls.

## Notes

Return named fields synchronously and copy values during the callback. On Android, installation fails for an already watched or replaced method. Calls may outlive the watch.
