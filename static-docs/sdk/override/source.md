# override.source · Source locations

## When to use it

Use override.source to change locals at a particular line. Android also supports early return. Code before the breakpoint has already executed.

## Example

### Install the override

```js
const overrideId = await override.source({ file: '/project/Cart.kt', line: 25 }, { count: 0 })
```

### Complete script with cleanup

```js
export default async function() {
  // Android example. Match the file, line, and local name to this build.
  const overrideId = await override.source(
    { file: '/project/Cart.kt', line: 25, condition: ({ get }) => get('count') > 0 },
    { count: 0 }
  )
  try {
    await drive.click('R.id.refresh')
    await drive.wait('R.id.empty_cart', 'visible')
    return true
  } finally {
    await override.remove(overrideId)
  }
}
```

## Parameters

| Parameter | Android | iOS |
| --- | --- | --- |
| `definition` | file and line with optional synchronous condition | File and line with an optional synchronous condition |
| `overrides` | Map local names to constants or synchronous functions | Supported JSON values or synchronous callbacks |
| `earlyReturn` | Constant or synchronous function with get for local access | Unsupported |

## Return value

### Installation result

`const overrideId = await override.source(definition, overrides, earlyReturn)` returns an ID. On Android, the class may still be loading, so the line may be unbound or unreached.

| Call | Success result | Meaning |
| --- | --- | --- |
| `await override.source(...)` | `string` | Request registered. Changes or early returns occur only on a matching hit. |
| `await override.remove(overrideId)` | `undefined` | Removed. Previous assignments, early returns, and side effects persist. |

### Verify the override

The example sets `count` to 0 at the hit and waits for the empty cart. Successful waiting and cleanup return `true`. This alone cannot distinguish a triggered override from an already empty cart.

First run [inspect.source](../inspect/source.md#return-value) separately to check hits and values. Successful `override.remove(overrideId)` confirms cleanup only and supplies no hit counts or snapshots. Installation or removal failures throw at the corresponding await.

## Notes

On Android, pass `undefined` as the second argument to return early without modifying locals.

**iOS write limits**

You can change local variables only. Parameters are read-only. Choose an executable line after initialization and before the value is used. Build optimizations can limit which variables are writable.

- Numbers and booleans are supported.
- Unoptimized Swift builds also support `String` and single-level optionals of strings, integers, floating-point numbers and booleans. Use `null` for `nil`.
- Unoptimized Objective-C builds also support `NSString`, `NSNumber`, `NSArray` and `NSDictionary`. Supply matching JSON values. A top-level `null` sets the variable to `nil`. Nested nulls become `NSNull`.

**Only change strong Objective-C references.** MEU treats object assignments as strong. Writing other references can crash the app.
