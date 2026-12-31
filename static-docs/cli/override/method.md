# meu override method

Temporarily replace a method’s return value. Both constants and callback results must match the original return type. For example, use `0` or `1` for iOS `BOOL`.

## Example

Make `getCount()` return zero to test the empty cart on Android. Replace the class and method with your own.

```sh
meu override method --class com.example.Cart --method getCount --argument-types '[]' --return 0
```

Example response

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

Refresh the cart and check that the empty state appears. Remove the override in the same session using the ID you received, even if the check fails.

```sh
meu override remove ov-m5h2td00-a6k9rs-1
```

Successful removal returns `{"ok":true}`.

### iOS alternative

Use the Objective-C selector, including its prefix. After checking the cart, remove this override with its own ID as shown above.

```sh
meu override method --class Cart --selector='- itemCount' --return 0
```

## Parameters

[Callback modules](../exec.md#callback-modules) accept synchronous inline modules such as `export default () => true`, or paths such as `./hooks.js` and `./hooks.js#functionName`.

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--class` | Required | Fully qualified Java class name on Android or Objective-C class name on iOS. |
| `--method` | Required on Android | Java method name. Omit the iOS selector. |
| `--argument-types` | Optional | Android overload argument types as a JSON array in the shell. Use an empty array for no arguments. |
| `--selector` | Required on iOS | Objective-C selector with instance or class prefix, e.g. `- refresh:`. |
| `--return` | Exactly one | Fixed return value as JSON text in the shell. Excludes return-js. |
| `--return-js` | Exactly one | Callback module receiving the original arguments and returning the replacement. |
| `--filter-js` | Optional | Callback module receiving arguments in declaration order (excluding iOS self and _cmd). Return true to override or false to run the original. For `- allowsCount:`, try `export default count => count > 10`. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `overrideId` | string | New override ID on installation. |
