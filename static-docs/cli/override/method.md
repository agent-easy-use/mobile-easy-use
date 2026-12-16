# meu override method

Temporarily replace a method’s return value. Both constants and callback results must match the original return type. For example, use `0` or `1` for iOS `BOOL`.

## Example

Save `result.overrideId` from installation. This example extracts it with `jq`. Remove the override in the same session after testing.

```sh
override_id=$(meu override method --class com.example.Cart --method getCount --argument-types '[]' --return 0 | jq -er '.result.overrideId')
# Call the method and check its new return value
meu override remove "$override_id"
```

On iOS use an Objective-C class name and selector. For instance selectors starting with `- `, use an equals sign to bind the value to the option.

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
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `result.overrideId` | string | New override ID on installation. Removal returns the same ID. |
