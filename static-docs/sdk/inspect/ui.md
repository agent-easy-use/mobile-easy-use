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

Read the subtree rooted at the target to identify containers and children.

### Example

```js
const root = await inspect.ui.tree('R.id.api_main_root', 2)
const childClasses = root.children.map(node => node.className)
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |
| `depth` | Optional, 0–64 (default 3). Root depth is 0. |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `className` | string | Runtime class name. |
| `target` | Native object | Current View / UIView, reusable in the next UI query. |
| `bounds` | Rectangle | Local x, y, width, and height in pixels. |
| `children` | Node array | Visited children. Empty at the depth limit. |

## inspect.ui.layout {#layout}

Read layout in local coordinates.

### Example

```js
const { bounds } = await inspect.ui.layout('R.id.api_menu_input')
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `bounds` | Rectangle | Control bounds with x, y, width, and height. |
| `unit` | 'px' | Layout uses pixels. |
| `density` / `scale` | number | Android density converts to dp. iOS scale converts to points. |

## inspect.ui.layoutInParent {#layoutInParent}

Read layout in parent coordinates.

### Example

```js
const { targetBounds } = await inspect.ui.layoutInParent('R.id.api_menu_input')
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `bounds` | Rectangle | Parent bounds with x, y, width, and height. |
| `targetBounds` | Rectangle | Control bounding box in parent coordinates. |
| `unit` | 'px' | Layout uses pixels. |
| `density` / `scale` | number | Android density converts to dp. iOS scale converts to points. |

## inspect.ui.layoutInWindow {#layoutInWindow}

Read layout in window coordinates.

### Example

```js
const { targetBounds } = await inspect.ui.layoutInWindow('R.id.api_menu_input')
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `bounds` | Rectangle | Window bounds with x, y, width, and height. |
| `targetBounds` | Rectangle | Control bounding box in window coordinates. |
| `unit` | 'px' | Layout uses pixels. |
| `density` / `scale` | number | Android density converts to dp. iOS scale converts to points. |

## inspect.ui.layoutInScreen {#layoutInScreen}

Read layout in screen coordinates.

### Example

```js
const { targetBounds } = await inspect.ui.layoutInScreen('R.id.api_menu_input')
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. Control ID, path, or native View / UIView. See [Locating elements](../../intro/element.md). |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `bounds` | Rectangle | Screen bounds with x, y, width, and height. |
| `targetBounds` | Rectangle | Control bounding box in screen coordinates. |
| `unit` | 'px' | Layout uses pixels. |
| `density` / `scale` | number | Android density converts to dp. iOS scale converts to points. |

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
| None | Use the current app window. |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `filePath` | string | Image file path on the host. |
| `width`、`height` | number | Output width and height in pixels. |
| `format`、`unit` | string | Format png or jpeg, unit px. |
| `region`、`sourceBounds` | Rectangle | Capture bounds on screen and source region in window coordinates, respectively. |
| `highlight` | Rectangle or null | Null when no highlight is drawn. |
| `capturedAt`、`captureMethod` | string | Capture time and platform rendering method. |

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
| `format`、`unit` | string | Format png or jpeg, unit px. |
| `region`、`sourceBounds` | Rectangle | Capture bounds on screen and source region in window coordinates, respectively. |
| `highlight` | Rectangle or null | Null when no highlight is drawn. |
| `capturedAt`、`captureMethod` | string | Capture time and platform rendering method. |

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
| `format`、`unit` | string | Format png or jpeg, unit px. |
| `region`、`sourceBounds` | Rectangle | Capture bounds on screen and source region in window coordinates, respectively. |
| `highlight` | Rectangle or null | Highlight bounds in output pixels, null when disabled. |
| `capturedAt`、`captureMethod` | string | Capture time and platform rendering method. |
