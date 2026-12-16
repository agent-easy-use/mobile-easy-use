# override.source · Source locations

## When to use it

Use override.source to change locals or return early at a particular line. Code before the breakpoint has already executed.

## Example

```js
export default async function() {
  // Android example. Match the file, line, and local name to this build.
  const overrideId = await override.source(
    { file: '/project/Cart.kt', line: 25, condition: ({ get }) => get('count') > 0 },
    { count: 0 }
  )
  try {
    const click = await drive.click('R.id.refresh')
    if (!click.ok) throw new Error(click.error.message)
    return await drive.wait('R.id.empty_cart', 'visible')
  } finally {
    await override.remove(overrideId)
  }
}
```

## Parameters

| Parameter | Android | iOS |
| --- | --- | --- |
| `definition` | file and line with optional synchronous condition | Source file and line or SDK address form, with optional native condition |
| `overrides` | Map local names to constants or synchronous functions | Map local names to LLDB expression strings |
| `earlyReturn` | Constant or synchronous function with get for local access | Native expression string compatible with the return type |

## Return value

### Installation result

`const overrideId = await override.source(definition, overrides, earlyReturn)` returns an ID. On Android, the class may still be loading, so the line may be unbound or unreached.

| Call | Success result | Meaning |
| --- | --- | --- |
| `await override.source(...)` | `string` | Request registered. Changes or early returns occur only on a matching hit. |
| `await override.remove(overrideId)` | `undefined` | Removed. Previous assignments, early returns, and side effects persist. |

### Verify the override

The example sets `count` to 0 at the hit and waits for the empty cart. Successful waiting and cleanup return `{"ok": true}`. This alone cannot distinguish a triggered override from an already empty cart.

First run [inspect.source](../inspect/source.md#return-value) separately to check hits and values. Successful `override.remove(overrideId)` confirms cleanup only and supplies no hit counts or snapshots. Installation or removal failures throw at the corresponding await.

## Notes

Provide assignments, early return, or both. Pass undefined as the second argument for early return alone. Swift ABI limitations can yield incorrect return values even when LLDB reports success. Prefer changing Swift locals. Check actual hits with [inspect.source](../inspect/source.md) first.
