# inspect.ui · User interface

Use `inspect.ui` to query live native controls, explore subtrees, inspect layout and visual style, and capture windows or elements. All methods return promises. The SDK schedules UI access on the main thread. Use these snippets inside async scripts.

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

Check whether any part of a control is visible. Use [style](#style) to distinguish full from partial visibility and inspect the visible area and reason.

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

`inspect.ui.tree` returns a lightweight hierarchy by default. Find a node by class name, identifier or text, then use its `meuId` in the same session to target that exact control. Use `inspect.ui` to check its state, explore its subtree, inspect its layout or style, or capture a screenshot. Use `drive` to click, enter text or scroll.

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
| Size rules | `layoutParams.width`, `layoutParams.height`, `minWidth`, `minHeight` | — |
| Dimensions that differ from the actual size | — | Intrinsic size (`intrinsicContentSize`) |
| Safe area | — | `safeAreaInsets` |
| Units and conversion | `unit`, `density` | `unit`, `scale` |

Size rules, size differences, and safe area insets appear when applicable. Divide pixels by `density` for Android dp or by `scale` for iOS points.

## inspect.ui.style {#style}

Use `style(target)` to investigate why a control looks clipped, faded or shifted. Pass a control ID, path, native view or temporary `meuId` from [tree](#tree). A missing target raises `ELEMENT_NOT_FOUND`.

```js
const style = await inspect.ui.style('meuId::12')
console.log(style.visible)
if (style.visibilityReason) console.log(style.visibilityReason)
if (style.visibleBounds) console.log(style.visibleBounds)
```

### How much of the control is visible?

| `visible` | Meaning | Additional fields |
| --- | --- | --- |
| `full` | The entire control is visible | — |
| `partial` | Part of the control is visible | `visibilityReason` and `visibleBounds` |
| `none` | The control is invisible | `visibilityReason` |

[isVisible](#isVisible) returns `true` for both `full` and `partial`. Visibility accounts for the display state, opacity and visible area of the control and its ancestors. Use a [window screenshot](#screenshotElementInWindow) to check for overlapping controls or clipping around complex shapes.

- `visibilityReason` gives one cause, such as `hidden`, `ancestorHidden`, `transparent` (very low opacity) or `outsideWindow`. Android can report `clipped` and iOS can identify clipping by a parent container as `ancestorClipping`.
- `visibleBounds` describes the remaining area in screen pixels. `x` and `y` locate the top-left corner, and `width` and `height` give its size. To compare it with `bounds` from [tree](#tree), set `space` to `'screen'`.

### What affects the control’s appearance?

| Field | Meaning |
| --- | --- |
| `alpha` | The control’s own opacity, from 0 (transparent) to 1 (opaque). |
| `effectiveAlpha` | Opacity including the effect of ancestors. Present when it differs from `alpha`. |
| `backgroundColor` | Solid fill in `#AARRGGBB`. Omitted when unset and `null` when a single color is unavailable. |
| `transform` | Active transformations such as translation, scale and rotation. Present when a transform applies. |

For example, if `alpha` is `1` and `effectiveAlpha` is `0.5`, the control looks faded because a parent reduces its opacity. The color on screen also depends on opacity and overlapping layers. `backgroundColor` gives the control’s own fill.

Android reports translation, scale, rotation (degrees) and applicable pivot coordinates. iOS uses a two-dimensional affine matrix. `tx` and `ty` give the translation, while `a`, `b`, `c` and `d` together describe effects such as scaling and rotation. Distances are in pixels.

Results also include `className`, `unit` (`px`), and Android `density` or iOS `scale`.

### Text content and layout

`text` describes the target itself. Supported controls include Android `TextView` and its subclasses, and iOS `UILabel`, titled `UIButton`, `UITextField` and `UITextView`. Password fields omit the entire `text` object.

| Field | Meaning |
| --- | --- |
| `text.content` | Source text. Buttons report the title for the current state. |
| `text.fontSize` | Base font size in px. Automatic shrinking on iOS can make the drawn text smaller. |
| `text.color` | Base text color in `#AARRGGBB`. Individual runs of rich text can differ. |

iOS omits unavailable font or color fields. A color that cannot be represented as a single value returns `null`.

After layout, Android also reports the following fields.

| Field | Meaning |
| --- | --- |
| `text.lineCount` | Number of lines laid out, including lines clipped by parent containers. |
| `text.lineWidths` | Layout width of each line in px, including trailing whitespace. |
| `text.ellipsized` | Whether the system applied an ellipsis to any line. |
| `text.displayedText` | Present only when `ellipsized` is `true`. Includes text transformations and the native ellipsis. Explicit breaks remain, and soft wraps add no newline characters. |

A fully visible control can still have an abbreviated title. Check a [window screenshot](#screenshotElementInWindow) to verify which text is visible and whether other controls overlap it.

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
