# meu inspect method

Record calls to a method.

## Example

Save `result.watchId` from the initial response. The example extracts it with `jq`. Run subsequent commands in the same session.

```sh
watch_id=$(meu inspect method --class CartViewController --selector='- refresh:' | jq -er '.result.watchId')
# Trigger the target method in the app
meu inspect current "$watch_id"
meu inspect stop "$watch_id"
```

Call `current` repeatedly for cumulative snapshots. Call `stop` to get the final snapshot and release the ID.

## Missing Swift method calls

Check the runtime class name (usually `ModuleName.ClassName`), Objective-C selector, and whether the method ran after installation. Even for an `NSObject` subclass, the method must be visible to Objective-C and the call must use Objective-C message dispatch.

To observe calls from Swift, use `@objc dynamic` on compatible signatures. `@objc` exposes the selector and `dynamic` forces dynamic dispatch from Swift. `@objcMembers` alone does not guarantee this. Completion logs may suffice to verify the result.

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
