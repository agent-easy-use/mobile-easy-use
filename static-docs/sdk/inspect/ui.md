# inspect.ui · User interface

Use `inspect.ui` to query live native controls, explore subtrees, measure layout, and capture windows or elements. All methods return promises. The SDK schedules UI access on the main thread. Use these snippets inside async scripts.

## inspect.ui.isExisting {#isExisting}

Check whether a control remains in the hierarchy.

### Example

```js
const matched = await inspect.ui.isExisting('R.id.api_menu_input')
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| Result | boolean | True if found, false otherwise. |

## inspect.ui.isVisible {#isVisible}

Check display properties and visible geometry.

### Example

```js
const matched = await inspect.ui.isVisible('R.id.api_menu_input')
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| Result | boolean | True if the platform considers it visible. Ignores occlusion by other views. False if missing. |

## inspect.ui.isHidden {#isHidden}

Check whether an existing control is hidden.

### Example

```js
const matched = await inspect.ui.isHidden('R.id.api_menu_input')
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| Result | boolean | True if found but invisible. False if removed. |

## inspect.ui.isFocused {#isFocused}

Check input focus before typing.

### Example

```js
const matched = await inspect.ui.isFocused('R.id.api_menu_input')
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| Result | boolean | Android checks View input focus and iOS checks first responder status. False if missing. |

## inspect.ui.isEnabled {#isEnabled}

Check whether the target is enabled.

### Example

```js
const matched = await inspect.ui.isEnabled('R.id.api_menu_input')
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| Result | boolean | Android reads isEnabled. iOS checks user interaction and, for UIControl, enabled. False if missing. |

## inspect.ui.tree {#tree}

`inspect.ui.tree` returns a lightweight hierarchy by default. Find a node by class name, identifier or text, then use its `meuId` in the same session to target that exact control. Use `inspect.ui` to check its state, inspect its layout or capture a screenshot. Use `drive` to click, enter text or scroll.

### Example

```js
const root = await inspect.ui.tree('R.id.api_main_root', 2)
const node = root.children[0]
if (node) {
  const target = `meuId::${node.meuId}`
  const layout = await inspect.ui.layout(target)
}
```

To compare positions across the subtree, set the third argument, `space`, to `'target'`. Each node’s `bounds` then uses the query root as its reference.

```js
const tree = await inspect.ui.tree('R.id.api_main_root', 2, 'target')
const childBounds = tree.children.map(child => child.bounds)
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |
| `depth` | Optional, 0–64 (default 3). Root depth is 0. |
| `space` | Optional. Use `local` (node), `parent` (local if parentless), `target` (query root), `window` or `screen`. |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `meuId` | number | Temporary ID for this view instance. Use it as `meuId::12`. See [Locating elements](../../intro/element.md#meuid). |
| `className` | string | Runtime class name. |
| `target` | Native object | Current View / UIView, reusable in the next UI query. |
| `bounds` | Rectangle | Specifying `space` adds x, y, width and height in pixels in the selected coordinate system. |
| `children` | Node array | Visited children. Empty at the depth limit. |

## inspect.ui.layout {#layout}

Inspect a control’s size, insets, and the layout rules that affect its size.

Use `layout(target)` to investigate unexpected sizing or spacing. Compare the control’s actual dimensions with its insets and any size rules. The [target](../../intro/element.md) can be a control ID, a path, or a `meuId` from the same session.

```js
const layout = await inspect.ui.layout('meuId::12')
```

### Use Layout with Tree

Query a container with `space` set to `'target'` to see where each control sits relative to that container. This example reads the first child’s position from `bounds` and uses its `meuId` to inspect its own layout.

```js
const container = await inspect.ui.tree('R.id.api_main_root', 2, 'target')
const child = container.children[0]
if (child) {
  const { x, y } = child.bounds
  const layout = await inspect.ui.layout(`meuId::${child.meuId}`)
  console.log({ x, y, layout })
}
```

### Return value

Sizes and insets are in pixels (`px`). `width` and `height` give the control’s own dimensions before rotation or scaling.

| Information | Android | iOS |
| --- | --- | --- |
| Control type | `className` | `className` |
| Actual size | `width`, `height` | `width`, `height` |
| Content insets | `padding` | `layoutMargins` |
| Size rules | `layoutParams`, `minWidth`, `minHeight` | — |
| Dimensions that differ from the actual size | Measured size (`measuredWidth`, `measuredHeight`) | Intrinsic size (`intrinsicContentSize`) |
| Safe area | — | `safeAreaInsets` |
| Units and conversion | `unit`, `density` | `unit`, `scale` |

Size rules, size differences, and safe area insets appear when applicable. Divide pixels by `density` for Android dp or by `scale` for iOS points.

## inspect.ui.style {#style}

Inspect a control’s translation, scale, rotation, and clipping settings.

If a control appears smaller than its layout size or shifted from its expected position, use `style(target)` to check its own transform. To inspect how a container clips its children, query the container’s `meuId`.

```js
const { transform, clipping } = await inspect.ui.style('meuId::12')
```

The result includes `className`, `unit` (`px`), and Android `density` or iOS `scale`. An active transform adds `transform`.

| Platform | Transform (`transform`) | Clipping settings (`clipping`) |
| --- | --- | --- |
| Android | Non-default translation, scale, and rotation components. Scaling or rotation also includes the pivot. Distances are in pixels and angles in degrees. | Containers report `clipChildren` and `clipToPadding`. An explicit clip rectangle adds `clipBounds` in local pixels. |
| iOS | Affine matrix components `a`, `b`, `c`, `d`, `tx`, and `ty`. The translations `tx` and `ty` are in pixels. | `clipsToBounds` indicates whether the view clips its children to its own bounds. |

To check the rendered result, use the same `meuId` to [capture the control in its window](#screenshotElementInWindow).

## inspect.ui.screenshotWindow {#screenshotWindow}

Save the entire current app window.

### Example

```js
const image = await inspect.ui.screenshotWindow()
return { path: image.filePath, width: image.width, height: image.height }
```

### Parameters

| Parameter | Description |
| --- | --- |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `filePath` | string | Image file path on the host. |
| `width`、`height` | number | Output width and height in pixels. |

For format, capture bounds, highlight, timestamp, and rendering method, use `inspect.ui.screenshotWindow({ detailed: true })`.


## inspect.ui.screenshotElement {#screenshotElement}

Element screenshots crop the window image. Overlapping views may appear in the crop.

Crop the target element from its window.

### Example

```js
const image = await inspect.ui.screenshotElement('R.id.api_menu_input')
return { path: image.filePath, width: image.width, height: image.height }
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `filePath` | string | Image file path on the host. |
| `width`、`height` | number | Output width and height in pixels. |

For format, capture bounds, highlight, timestamp, and rendering method, use `inspect.ui.screenshotElement(target, { detailed: true })`.


## inspect.ui.screenshotElementInWindow {#screenshotElementInWindow}

Save the target window and optionally highlight the element.

### Example

```js
const image = await inspect.ui.screenshotElementInWindow('R.id.api_menu_input', true)
return { path: image.filePath, width: image.width, height: image.height }
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |
| `highlight` | Optional boolean, default true. Pass false for the unmarked window. |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `filePath` | string | Image file path on the host. |
| `width`、`height` | number | Output width and height in pixels. |

For format, capture bounds, highlight, timestamp, and rendering method, use `inspect.ui.screenshotElementInWindow(target, true, { detailed: true })`.
