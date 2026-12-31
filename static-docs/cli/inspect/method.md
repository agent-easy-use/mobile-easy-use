# meu inspect method

Record calls to a method.

## Example

To see whether refreshing the cart calls `- refresh:` on iOS, start a watch before refreshing. Replace the class and selector with your own.

```sh
meu inspect method --class CartViewController --selector='- refresh:'
```

Example response

```json
{"watchId":"watch-m5h2td00-a6k9rs-1"}
```

Refresh the cart, then stop the watch in the same session using the ID you received.

```sh
meu inspect stop watch-m5h2td00-a6k9rs-1
```

An excerpt from the final snapshot

```json
{"data":[{"status":"returned","durationMs":1.4}]}
```

To check progress without stopping, run `meu inspect current watch-m5h2td00-a6k9rs-1` with your own ID before `stop`.

## Parameters

[Callback modules](../exec.md#callback-modules) accept synchronous inline modules such as `export default () => true`, or paths such as `./hooks.js` and `./hooks.js#functionName`.

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--class` | Required | Fully qualified Java class name on Android or Objective-C class name on iOS. |
| `--method` | Required on Android | Java method name. Omit the iOS selector. |
| `--argument-types` | Optional | Android overload argument types as a JSON array in the shell. Use an empty array for no arguments. |
| `--selector` | Required on iOS | Objective-C selector with instance or class prefix, e.g. `- refresh:`. |
| `--stack` | Optional | Stack depth to capture (nonnegative integer, default 0). |
| `--filter-js` | Optional | Callback module receiving the original arguments. Return true to process the call. |
| `--enter-js` | Optional | Callback module receiving `{ receiver, args }` and returning a JSON object of fields to record. |
| `--leave-js` | Optional | Callback module receiving `{ receiver, args, result, exception }` and returning a JSON object of fields to record. On iOS, `exception` is `undefined`. |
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

## Missing Swift method calls

Check the runtime class name (usually `ModuleName.ClassName`), Objective-C selector, and whether the method ran after installation. Even for an `NSObject` subclass, the method must be visible to Objective-C and the call must use Objective-C message dispatch.

To observe calls from Swift, use `@objc dynamic` on compatible signatures. `@objc` exposes the selector and `dynamic` forces dynamic dispatch from Swift. `@objcMembers` alone does not guarantee this. Completion logs may suffice to verify the result.
