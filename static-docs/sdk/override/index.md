# override · Change runtime behavior

## Why use override?

To test an empty cart with a populated account, use `override` to make the count method return 0. Refresh normally, check the empty state, then restore the original method.

Choose a method override for values queried on each refresh, a field or property for stored configuration, and a source location for locals in a specific branch. Save each override ID and await removal after testing. Previously written data and rendered screens still follow the app’s update cycle.

## Supported APIs

| API | When it takes effect | Typical use |
| --- | --- | --- |
| [override.method](./method.md) | On matching calls | Supply a constant or compute a result from arguments. |
| [override.field](./field.md) | Write once at installation and restore on removal | Adjust an Android static or instance field or an iOS instance property. |
| [override.source](./source.md) | When execution reaches the location and the condition matches | Change local variables. Android also supports early return. |
