# MEU JavaScript Authoring Guide

MEU runs JavaScript inside the connected Android or iOS app. Its SDK provides `drive`, `inspect`, `override`, and `element` as globals. Scripts can also call native APIs through Android’s `Java` or iOS’s `ObjC` bridge.

## Run a first script

Save this visibility check as `check-visible.js`. The exported function receives the JSON value from the caller as a single argument.

```js
export default async function ({ target }) {
  const visible = await inspect.ui.isVisible(target)
  return { target, visible }
}
```

With your app connected, run this from the directory containing the script. Replace `R.id.sign_in` with an Android resource ID from your app, or use an accessibility identifier on iOS.

```sh
meu exec ./check-visible.js --args '{"target":"R.id.sign_in"}'
```

The script returns the target and a boolean indicating whether it is visible.

## Modules and functions

- **Entry functions.** `exec` calls the default export and awaits its result. To call a named export from a file, use `./file.js#functionName`. Return JSON-compatible data to the caller.
- **Imports.** Use static relative imports with explicit `.js` or `.mjs` extensions. Resolve paths relative to the importing file, or to the caller’s working directory for inline code. Dynamic imports, bare package names, Node built-ins, and circular imports are unsupported.
- **Session lifetime.** Each execution loads a fresh entry module. Imported dependencies are shared within the session. After editing an imported module, use a new session to load its changes.
- **Callbacks.** For a command’s `--xxx-js` option or corresponding MCP field, export a synchronous function. Inline source uses the default export. A file reference can select a named export with `#functionName`. Each callback receives the arguments defined by its option.

## MEU APIs

The examples below use a shopping app. Substitute identifiers and class names from your own app.

### drive — interact and wait

Use `drive.click`, `drive.longPress`, `drive.input`, and `drive.scroll` to act on the UI. Use `drive.wait` for a target state or `drive.waitUntil` for a condition computed by your script. Actions and waits resolve to `undefined` on success. Await them directly. A failure rejects with an error, so execution stops unless you catch it. Check `error.code` for conditions such as `TIMEOUT` and `error.lastCheckError` for the last predicate failure when available.

To open checkout, tap the checkout button and wait for the order summary to appear. A successful tap confirms input delivery. The wait tells you whether the destination became visible.

```js
export default async function () {
  await drive.click('R.id.checkout')
  await drive.wait('R.id.order_summary', 'visible')
  return true
}
```

On iOS, pass the corresponding accessibility identifiers to the same calls.

### inspect — query state and observe activity

Use `inspect.ui` for a snapshot of the current screen. State queries such as `isVisible` return a boolean. A valid query with no match returns `false` for a state check, while `tree` and `layout` reject. Use `screenshotWindow` to capture the whole window.

To see which controls are inside the order summary, read its UI tree. A depth of one includes the target and its immediate children.

```js
export default async function () {
  const summary = await inspect.ui.tree('R.id.order_summary', 1)
  return summary.children.map(child => child.className)
}
```

For observations that span an interaction, `inspect.log.watch`, `inspect.method.watch`, and `inspect.source.watch` resolve to a session-scoped watch ID. Return that ID if a later command will collect the results. Use `await inspect.current(watchId)` to read the records so far and `await inspect.stop(watchId)` to collect the final snapshot.

For `inspect.source.watch`, use a synchronous condition such as `({ get }) => get('price') > 0`. Capture a local by name or compute a field in JavaScript with `{ capture: { doubled: ({ get }) => get('price') * 2 } }`. On arm64 iOS, keep your local Xcode build. In `.meu/config.json`, set `ios.debugger.derivedDataPath` for a custom build directory or `ios.debugger.dsymPaths` for matching dSYMs.

Snapshots contain `data` and an optional `error` string. Preserve partial records on failure. Log entries contain tag, level, and message. Method records contain status, duration, and any requested callback or stack data. Source records contain requested captures and stacks. Every record includes `timestamp`, `threadId`, and `threadName` (nullable). Source snapshots can also include `location.status` (`waiting` or `bound`) and `location.method` (the bound method signature, or `null` if unavailable).

Screenshots return `{ filePath, width, height }`. Request full capture metadata with `screenshotWindow({ detailed: true })`, `screenshotElement(target, { detailed: true })`, or `screenshotElementInWindow(target, true, { detailed: true })`.

### override — temporarily change app behavior

Use `override.method` to replace a method result, `override.field` to set a field or property, or `override.source` to change a value at a source location. For `override.source`, both platforms accept local names mapped to constants or synchronous callbacks such as `{ price: ({ get }) => get("price") * 2 }`. On arm64 iOS, only local variables can be changed. Parameters are read-only. Matching debug symbols enable writes to numbers and booleans. Unoptimized direct stack locals also support Swift String and single Optionals of String, numbers and Bool, plus Objective-C NSString, NSNumber, NSArray and NSDictionary. Use null for nil. MEU assumes Objective-C object locals are strong ARC references. Other ownership can crash the app. Already loaded copies can keep their original values. Only Android supports source-level early return. Successful installation returns an override ID. Keep it until you can call `override.remove(id)` in the same session. Removing the override ends the replacement. Business actions already triggered by it persist.

Suppose refreshing the Android cart calls `Cart.getCount()`. To exercise the empty-cart screen, make that method return zero, refresh the cart, and wait for its empty-state view. The `finally` block removes the override even if the refresh or wait fails.

```js
export default async function () {
  const overrideId = await override.method(
    { className: 'com.example.Cart', method: 'getCount', argumentTypes: [] },
    0
  )
  try {
    await drive.click('R.id.refresh_cart')
    await drive.wait('R.id.empty_cart', 'visible')
    return true
  } finally {
    await override.remove(overrideId)
  }
}
```

### element — access a native view

Use `element.findUiView` when you need a platform-specific property or method. A valid query resolves to an Android view or an iOS UIView, or to `null` when nothing matches. Read UI properties inside a synchronous `common.runOnMainThread` callback and return plain values to the caller.

For example, if the iOS order total is a UILabel with accessibility identifier `checkout.total`, this script returns its displayed text. A missing label or a label with no text yields `null`.

```js
export default async function () {
  const label = await element.findUiView('checkout.total')
  if (label === null) return null
  return await common.runOnMainThread(() => {
    const text = label.text()
    return text === null ? null : text.toString()
  })
}
```

## Presets

A preset is a project JavaScript module that exposes reusable app-specific functions. Look in `.meu/presets/android/` or `.meu/presets/ios/` for the feature you need. Read its `index.d.ts` for the function signature, then import the function directly from `index.js` using a path relative to your script. MEU loads these imports without a build step.

For example, if your Android checkout screen has a button with the resource ID `place_order`, you can expose that check in a preset.

```js
// .meu/presets/android/checkout/index.js
export function isPlaceOrderVisible() {
  return inspect.ui.isVisible('R.id.place_order')
}
```

A script at your project root can then import and call the function:

```js
// check-checkout.js
import { isPlaceOrderVisible } from './.meu/presets/android/checkout/index.js'

export default async function () {
  return { buttonVisible: await isPlaceOrderVisible() }
}
```

With your app connected, run `meu exec ./check-checkout.js` from your project root.

## Frida APIs

Scripts can use Frida's JavaScript APIs directly. This module returns the current app's process ID:

```js
export default () => Process.id
```

Run `meu help js` to get the absolute paths to the installed declarations for MEU Android, MEU iOS, Frida GumJS, Android Java, and iOS ObjC.
