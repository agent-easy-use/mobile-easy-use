# drive · Input gestures

Wait for each gesture to finish. To verify its effect, [wait for a condition](./wait.md). Replace the control names with ones on your screen.

## drive.click {#click}

Tap the target. On the Android ApiDemo home screen, this opens the input demo.

### Example

```js
const result = await drive.click('R.id.api_menu_input')
if (!result.ok) throw new Error(result.error.message)
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. [Control ID, path, native object, or coordinates](../../intro/element.md). Android uses physical pixels and iOS uses points. |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `ok` | boolean | True on success. |
| `action` | string | Gesture type click. |
| `error` | object | Failure code and message. Check the screen before retrying. |

## drive.longPress {#longPress}

Hold for 600 ms to trigger actions such as a context menu.

### Example

```js
const result = await drive.longPress('cart.item')
if (!result.ok) throw new Error(result.error.message)
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. [Control ID, path, native object, or coordinates](../../intro/element.md). Android uses physical pixels and iOS uses points. |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `ok` | boolean | True on success. |
| `action` | string | Gesture type longPress. |
| `error` | object | Failure code and message. Check the screen before retrying. |

## drive.input {#input}

Tap the field, clear it, and type. Use an empty string to clear only. Android skips clearing known empty fields. If text is unreadable, it sends Ctrl+A and Backspace. Results depend on shortcut support.

### Example

```js
const result = await drive.input('form.text', 'hello')
if (!result.ok) throw new Error(result.error.message)
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. [Control ID, path, native object, or coordinates](../../intro/element.md). Android uses physical pixels and iOS uses points. |
| `text` | Required string. Android text must be representable by KeyCharacterMap. |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `ok` | boolean | True on success. |
| `action` | string | Gesture type input. |
| `textLength` | number | Length of the input text. |
| `error` | object | Failure code and message. Check the screen before retrying. |

## drive.scroll {#scroll}

Swipe in the specified direction. Momentum scrolling may continue after return.

### Example

```js
const result = await drive.scroll('form.results', 'up')
if (!result.ok) throw new Error(result.error.message)
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. [Control ID, path, native object, or coordinates](../../intro/element.md). Android uses physical pixels and iOS uses points. |
| `direction` | Required. Choose up, down, left, or right. |

### Return value

| Value or field | Type | Description |
| --- | --- | --- |
| `ok` | boolean | True on success. |
| `action` | string | Gesture type scroll. |
| `direction` | string | Direction of finger movement. |
| `startX`、`startY`、`endX`、`endY` | number | Actual start and end coordinates. |
| `error` | object | Failure code and message. Check the screen before retrying. |
