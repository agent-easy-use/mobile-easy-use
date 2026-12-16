# meu inspect log

Collect new logs by tag.

## Example

| Platform and language | App source | Tag source |
| --- | --- | --- |
| Android · Java | `Log.d("Checkout", "started");` | First argument to `Log.d` |
| iOS · Objective-C | `NSLog(@"[Checkout] started");` | Leading `[Checkout]` in the message |
| iOS · Swift | `NSLog("[Checkout] started")` | Leading `[Checkout]` in the message |

Use `--tag Checkout` for all three examples. Start the watch before triggering the log.

Save `result.watchId` from the initial response. The example extracts it with `jq`. Run subsequent commands in the same session.

```sh
watch_id=$(meu inspect log --tag Checkout | jq -er '.result.watchId')
# Trigger the action that emits this tag
meu inspect current "$watch_id"
meu inspect stop "$watch_id"
```

Call `current` repeatedly for cumulative snapshots. Call `stop` to get the final snapshot and release the ID.

## No logs after an action

Start the watch before the action and check that logging is enabled in this build. Android matches the exact tag emitted by the logging wrapper. On iOS check the leading `[TAG] ` in `NSLog` messages. This watch excludes Swift `print` and `os_log`.

For async work, watch completion or failure logs. When adding logs, use stable event names and essential results only. Avoid sensitive data.

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--tag` | Required | Exact Android tag or iOS NSLog tag prefix. Repeat for multiple tags. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `result.watchId` | string | Watch ID valid only in the session that created it. |

`current` and `stop` return snapshots with the same structure.

| Field | Type | Description |
| --- | --- | --- |
| `result.ok` | boolean | Whether collection succeeded. |
| `result.data` | array | Cumulative records. May contain partial data on failure. |
| `result.error` | string / null | Failure reason, or null on success. |
