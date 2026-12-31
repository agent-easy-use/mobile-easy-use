# override.method · Method return values

## When to use it

Temporarily supply a method result to test dependent branches. This Android example overrides a cart count, refreshes, waits for the empty state, and removes the override.

## Example

### Install the override

```js
const overrideId = await override.method({ className: 'com.example.Cart', method: 'getCount', argumentTypes: [] }, 0)
```

### Complete script with cleanup

```js
export default async function() {
  const overrideId = await override.method(
    { className: 'com.example.Cart', method: 'getCount', argumentTypes: [] },
    0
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
| `definition` | className and method, with argumentTypes for overloads | className and selector with `- ` for instance or `+ ` for class methods |
| `definition.filter` | Optional synchronous predicate receiving original arguments. True activates replacement | Same as Android with native ABI arguments |
| `returnInstead` | Java bridge compatible value or `(...args) => value` | Value or synchronous function matching the return ABI, e.g. 0 or 1 for BOOL |

## Return value

### Installation result

`const overrideId = await override.method(definition, returnInstead)` returns the installation ID. The app receives `0` from `getCount()` while the script holds `overrideId`.

| Call | Success result | Meaning |
| --- | --- | --- |
| `await override.method(...)` | `string` | Subsequent matching calls use the replacement value or function. |
| `await override.remove(overrideId)` | `undefined` | This layer is removed. Subsequent calls use the previous implementation. |

### Read the example result

The example explicitly returns `true` after the empty state appears. The `finally` block removes the override even when the wait fails.

The boolean indicates whether the empty state appeared. Refresh again after removal to check the actual count. Missing methods, ambiguous Android overloads, and cleanup failures throw at the corresponding await.

## Notes

Filters and return callbacks run synchronously at the call site. Errors are reported and execution falls back to the original method. Android rejects targets with existing implementations such as watches. Remove nested iOS overrides in reverse installation order.
