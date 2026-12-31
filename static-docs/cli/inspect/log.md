# meu inspect log

Collect new logs by tag.

## Example

Start watching before the app logs a message tagged `Checkout`.

```sh
meu inspect log --tag Checkout
```

Example response

```json
{"watchId":"watch-m5h2td00-a6k9rs-1"}
```

Start checkout, then stop the watch in the same session using the ID you received.

```sh
meu inspect stop watch-m5h2td00-a6k9rs-1
```

An excerpt from the final snapshot

```json
{"data":[{"tag":"Checkout","level":"d","message":"started"}]}
```

To check progress without stopping, run `meu inspect current watch-m5h2td00-a6k9rs-1` with your own ID before `stop`.

### Choosing a log tag

| Platform and language | App source | Tag source |
| --- | --- | --- |
| Android · Java | `Log.d("Checkout", "started");` | First argument to `Log.d` |
| iOS · Objective-C | `NSLog(@"[Checkout] started");` | Leading `[Checkout]` in the message |
| iOS · Swift | `NSLog("[Checkout] started")` | Leading `[Checkout]` in the message |

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--tag` | Required | Exact Android tag or iOS NSLog tag prefix. Repeat for multiple tags. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `watchId` | string | Watch ID valid only in the session that created it. |

`current` and `stop` return snapshots with the same structure.

| Field | Type | Description |
| --- | --- | --- |
| `data` | array | Cumulative records. May contain partial data on failure. |
| `error` | object | On capture failure, `code` is `CAPTURE_FAILED` and `message` explains why. The command keeps partial `data` and exits with 1. |

## No logs after an action

Start the watch before the action and check that logging is enabled in this build. Android matches the exact tag emitted by the logging wrapper. On iOS check the leading `[TAG] ` in `NSLog` messages. This watch excludes Swift `print` and `os_log`.

For async work, watch completion or failure logs. When adding logs, use stable event names and essential results only. Avoid sensitive data.
