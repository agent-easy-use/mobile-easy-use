# override

Set temporary test conditions in a development build. Save the override ID and remove it in the same session after testing. Replace sample methods, classes, and source locations with your own.

For scripts, see [SDK · override](../sdk/override/).

## Typical usage

Call `override.method` to temporarily replace a method’s return value.

```json
{"class":"com.example.Cart","method":"getCount","argument-types":[],"return":0}
```

Example `structuredContent`

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

Refresh the cart and check the empty state. Even if the check fails, call `override.remove` in the same session with the ID you received.

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

## Override types

[override.method](#method) · [override.field](#field) · [override.source](#source)

Specify `session` unless exactly one session is ready.

Read results from `structuredContent`. Check `isError` on failure.

[Callback modules](../cli/exec.md#callback-modules) accept synchronous inline modules such as `export default () => true` or paths such as `./hooks.js` and `./hooks.js#functionName`.

## override.method {#method}

Temporarily replace a method’s return value. Both constants and callback results must match the original return type. For example, use `0` or `1` for iOS `BOOL`.

```json
{"class":"com.example.Cart","method":"getCount","argument-types":[],"return":0}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `class` | Required | Fully qualified Java class name on Android or Objective-C class name on iOS. |
| `method` | Required on Android | Java method name. Omit the iOS selector. |
| `argument-types` | Optional | Argument types selecting an Android overload. Use an empty array for no arguments. |
| `selector` | Required on iOS | Objective-C selector with instance or class prefix, e.g. `- refresh:`. |
| `return` | Exactly one | Fixed return value. Excludes return-js. |
| `return-js` | Exactly one | Callback module receiving the original arguments and returning the replacement. |
| `filter-js` | Optional | Callback module receiving arguments in declaration order (excluding iOS self and _cmd). Return true to override or false to run the original. For `- allowsCount:`, try `export default count => count > 10`. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.overrideId` | string | Installed override ID. Use `override.remove` in the same session to remove it. |

## override.field {#field}

Writes an Android static field once. The app can still change it. Removal restores the original value, discarding intervening updates.

For Android instance fields or writable iOS Objective-C instance properties, use the SDK via `exec`. See [override.field](../sdk/override/field.md).

```json
{"class":"com.example.CartSettings","field":"itemLimit","value":5}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `class` | Required | Fully qualified Java class declaring the field. |
| `field` | Required | Android static field name. |
| `value` | Exactly one | Fixed JSON field value. Excludes value-js. |
| `value-js` | Exactly one | Android callback module. Its zero-argument function runs once at installation to supply the static field value. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.overrideId` | string | Installed override ID. Use `override.remove` in the same session to remove it. |

## override.source {#source}

Change locals at a source line. Android also supports early return.

```json
{"file":"./Cart.java","line":42,"values":{"count":0}}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `file` | Required | Local source path matching the current build. |
| `line` | Required | One-based source line number. |
| `values` | Conditionally required | Map local names to constants. Use `value-js` for computed values. |
| `value-js` | Optional | A zero-argument function returns a map of local names to constants or synchronous callbacks at installation. Excludes `values`. |
| `early-return` | Conditionally required | Android only. Supply the return value as JSON text. |
| `early-return-js` | Optional | Android callback module invoked after assignments on hit. Use `get` to compute the return value from locals. Excludes `early-return`. |
| `condition-js` | Optional | Return a boolean synchronously, e.g. `export default ({ get }) => get("count") > 0`. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.overrideId` | string | Installed override ID. Use `override.remove` in the same session to remove it. |

**iOS write limits**

You can change local variables only. Parameters are read-only. Choose an executable line after initialization and before the value is used. Build optimizations can limit which variables are writable.

- Numbers and booleans are supported.
- Unoptimized Swift builds also support `String` and single-level optionals of strings, integers, floating-point numbers and booleans. Use `null` for `nil`.
- Unoptimized Objective-C builds also support `NSString`, `NSNumber`, `NSArray` and `NSDictionary`. Supply matching JSON values. A top-level `null` sets the variable to `nil`. Nested nulls become `NSNull`.

**Only change strong Objective-C references.** MEU treats object assignments as strong. Writing other references can crash the app.

## List and remove overrides

### override.list {#list}

List overrides and targets in this session to investigate app behavior.

```json
{}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.overrides` | array | Session records with overrideId and definition, plus error if removal failed. |

### override.remove {#remove}

Remove an override using the ID saved at installation.

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `overrideId` | Required | Installed override ID from this session. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.overrideId` | string | Removed override ID. |
