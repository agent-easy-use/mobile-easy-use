# inspect.log · Watch logs

Subscribe with `inspect.log.watch(tags)`, trigger an action, then retrieve logs with the watchId.

## When to use it

Start collecting tagged logs before interacting. This example follows Android ApiDemo from a menu tap to the input screen.

## Example

### Start a watch

```js
const watchId = await inspect.log.watch(['MEU.ApiDemo'])
```

### Complete script with cleanup

```js
export default async function() {
  const watchId = await inspect.log.watch(['MEU.ApiDemo'])
  let snapshot
  try {
    await drive.click('R.id.api_menu_input')
    await drive.wait('R.id.api_input_root', 'visible')
  } finally {
    snapshot = await inspect.stop(watchId)
  }
  return snapshot
}
```

## Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| `tags` | required string[] | Nonempty tag array. Android matches tags exactly. iOS matches leading `[tag]` in NSLog messages. |

| Platform and language | App source | Tag source |
| --- | --- | --- |
| Android · Java | `Log.d("Checkout", "started");` | First argument to `Log.d` |
| iOS · Objective-C | `NSLog(@"[Checkout] started");` | Leading `[Checkout]` in the message |
| iOS · Swift | `NSLog("[Checkout] started")` | Leading `[Checkout]` in the message |

Use `await inspect.log.watch(['Checkout'])` in all three cases.

## Return value

### watch returns a watchId

`const watchId = await inspect.log.watch(tags)` returns a session-scoped string ID. The promise rejects for invalid arguments or installation failure.

| Member | Type | Usage |
| --- | --- | --- |
| `inspect.current(watchId)` | Promise resolving to a snapshot | Read all records so far and continue collecting. |
| `inspect.stop(watchId)` | Promise resolving to a snapshot | Stop collection and return all records. The example returns this snapshot to the caller. |

### current and stop return snapshots

Example Android snapshot with one log entry and illustrative values.

```json
{
  "data": [
    {
      "timestamp": "2026-12-17T10:00:00.123Z",
      "threadId": 12345,
      "threadName": "main",
      "tag": "MEU.ApiDemo",
      "level": "i",
      "message": "Input page opened"
    }
  ]
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `data` | Array of log records | Logs collected so far. Partial records may survive a failure. |
| `error` | string | Only present on failure. The data array may still contain partial records. |
| `data[].timestamp` | string | Log time in ISO 8601 format. |
| `data[].threadId` | number | Thread ID. |
| `data[].threadName` | string or null | Thread name, or null if unavailable. |
| `data[].tag` | string | Matched tag. |
| `data[].level` | string or null | Android log level. May be null on iOS. |
| `data[].message` | string | Message body. |

## Notes

Android captures text from `android.util.Log.d/i/w/e` in the current app’s Java or Kotlin code before system log filtering. Some records may be absent from logcat.

Keep watches short. Each subscription holds up to 10,000 records and 2 × 1024 × 1024 UTF-16 code units. At capacity, snapshots contain an error and partial data. Stop the watch even then.
