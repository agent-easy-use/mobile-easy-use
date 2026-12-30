# override.field · Fields and properties

## When to use it

Temporarily change an Android field or iOS instance property and restore its saved value afterward. This example adjusts the cart limit on a configuration object. Substitute your own class, accessor, and property names.

## Example

### With a `settings` instance

```js
const overrideId = await override.field({ instance: settings, property: 'itemLimit' }, 5)
```

### Complete script with cleanup

```js
export default async function() {
  const settings = ObjC.classes.CartSettings.sharedSettings()
  const overrideId = await override.field({ instance: settings, property: 'itemLimit' }, 5)
  try {
    return Number(settings.itemLimit())
  } finally {
    await override.remove(overrideId)
  }
}
```

## Parameters

| Platform and target | definition | value |
| --- | --- | --- |
| Android static field | `{className, field}` | Value compatible with the field type |
| Android instance field | `{instance, field}` with a Java wrapper instance | Same as above |
| iOS instance property | `{instance, property}` with an Objective-C instance | Value accepted by the setter. Requires working accessors |

## Return value

### Installation result

`const overrideId = await override.field(definition, value)` saves the current value, writes the replacement, and returns an ID. If the original limit was 20, installation sets it to 5 and removal restores 20.

| Call | Success result | Target state |
| --- | --- | --- |
| `await override.field(...)` | `string` | New value written. The SDK retains the original for restoration. |
| `await override.remove(overrideId)` | `undefined` | Original value restored even if the app changed the field in the meantime. |

### Read the example result

The example returns the temporary limit (5). The finally block restores the saved value before returning.

Installation throws for missing fields, missing accessors, or existing overrides. Awaiting removal throws if restoration fails.

## Notes

Installation and restoration have no thread guarantees. Meet thread requirements for both operations. The app can update the field after the initial write. On Android, choose either className or instance. Remove existing overrides before reusing a target. See [Locating elements](../../intro/element.md).
