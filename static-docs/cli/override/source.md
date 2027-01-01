# meu override source

Change locals at a source line. Android also supports early return.

## Example

Suppose line 42 of `Cart.swift` uses the initialized variable `price`. Substitute a file, line and variable from your app.

```sh
meu override source --file ./Cart.swift --line 42 --values '{"price":40}'
```

The command returns an `overrideId`. Here is an example response.

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

The ID confirms registration. Refresh the cart and check whether the price changes to 40. Even if the check fails, remove the override in the same session using the ID you received.

```sh
meu override remove ov-m5h2td00-a6k9rs-1
```

Removal returns `{"ok":true}`. Future calls use the app’s own price.

## Parameters

Use `--values` or `--value-js` to change variables. On Android you can also use `--early-return` or `--early-return-js`, alone or alongside variable changes.

[Callback modules](../exec.md#callback-modules) accept synchronous inline modules such as `export default () => true`, or paths such as `./hooks.js` and `./hooks.js#functionName`.

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--file` | Required | Local source path matching the current build. |
| `--line` | Required | One-based source line number. |
| `--values` | Conditionally required | Map local names to constants. Use `value-js` for computed values. |
| `--value-js` | Optional | A zero-argument function returns a map of local names to constants or synchronous callbacks at installation. Excludes `values`. |
| `--early-return` | Conditionally required | Android only. Supply the return value as JSON text. |
| `--early-return-js` | Optional | Android callback module invoked after assignments on hit. Use `get` to compute the return value from locals. Excludes `early-return`. |
| `--condition-js` | Optional | Return a boolean synchronously, e.g. `export default ({ get }) => get("price") > 0`. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `overrideId` | string | New override ID on installation. |

**iOS write limits**

You can change local variables only. Parameters are read-only. Choose an executable line after initialization and before the value is used. Build optimizations can limit which variables are writable.

- Numbers and booleans are supported.
- Unoptimized Swift builds also support `String` and single-level optionals of strings, integers, floating-point numbers and booleans. Use `null` for `nil`.
- Unoptimized Objective-C builds also support `NSString`, `NSNumber`, `NSArray` and `NSDictionary`. Supply matching JSON values. A top-level `null` sets the variable to `nil`. Nested nulls become `NSNull`.

**Only change strong Objective-C references.** MEU treats object assignments as strong. Writing other references can crash the app.
