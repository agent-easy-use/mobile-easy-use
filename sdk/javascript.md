# MEU JavaScript Authoring Guide

The MEU APIs cover most tasks. Use `drive` to interact with the UI, `inspect` to read UI state or observe method calls, and `override` to temporarily change a method's return value. For a custom step, you can also use Frida APIs in the same script. For example, click a button with MEU, then use Android's `Java` or iOS's `ObjC` bridge to call an existing app method and read the resulting state.

This script checks whether a control is visible. Pass `{"target":"R.id.api_menu_input"}` through the CLI or MCP to check the input-page button in the Android ApiDemo. On iOS, pass the control's accessibility identifier.

```js
export default async function ({ target }) {
  const visible = await inspect.ui.isVisible(target)
  return { target, visible }
}
```

## Modules and functions

Scripts run in Frida's JavaScript runtime and use ES6 module syntax (`import` and `export`). Node.js modules such as `node:fs` cannot be imported directly.

## MEU APIs

| Task | JavaScript API | Usage |
| --- | --- | --- |
| Interact with the UI or wait for a page | `drive.click`, `drive.longPress`, `drive.input`, `drive.scroll`, `drive.wait`, `drive.waitUntil` | Await the operation and check the result's `ok` field. |
| Read UI state or layout, or take a screenshot | `inspect.ui.isVisible(target)`, `inspect.ui.tree(target)`, `inspect.ui.layout(target)`, `inspect.ui.screenshotWindow()` | Await the call to get a boolean, node tree, layout, or screenshot result. |
| Observe logs, method calls, or source locations | `inspect.log.watch`, `inspect.method.watch`, `inspect.source.watch` | Save the returned watchId. Read cumulative records with `await inspect.current(watchId)` and save the final snapshot from `await inspect.stop(watchId)`. |
| Temporarily change a method result, field, or behavior at a source line | `override.method`, `override.field`, `override.source` | Save the returned overrideId. Call `await override.remove(overrideId)` in a `finally` block. Field and source arguments depend on the platform. |
| Access a native view or run work on the UI thread | `element.findUiView(target)`, `common.runOnMainThread(fn)` | Use these when you need to call a native view method directly. |

To continue across commands, return `{ watchId }` or `{ overrideId }` from your script. Stop or remove the ID in the same session when finished, even if the operation fails.

For exact signatures, read the installed declaration file for your target platform: `sdk/android/index.d.ts` or `sdk/ios/index.d.ts`. For example, Android's `override.field` can identify a static field by class and field name. On iOS it takes an instance and a property name.

## Frida APIs

Scripts can use Frida's JavaScript APIs directly. This module returns the current app's process ID:

```js
export default () => Process.id
```

Run `meu help js` or call the MCP `help` tool with `{"topic":"js"}` to get the absolute paths to the installed declarations for MEU Android, MEU iOS, Frida GumJS, Android Java, and iOS ObjC.
