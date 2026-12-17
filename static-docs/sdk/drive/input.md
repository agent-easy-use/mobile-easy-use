# drive · Input gestures

Wait for each gesture to finish. To verify its effect, [wait for a condition](./wait.md). Replace the control names with ones on your screen.

Resolves to `undefined` on success. On failure, catch the error and check `error.code` and `error.message`. Input may have partially completed. Check the UI before retrying.

## drive.click {#click}

Tap the target. On the Android ApiDemo home screen, this opens the input demo.

### Example

```js
await drive.click('R.id.api_menu_input')
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. [Control ID, path, native object, or coordinates](../../intro/element.md). Android uses physical pixels and iOS uses points. |

## drive.longPress {#longPress}

Hold for 600 ms to trigger actions such as a context menu.

### Example

```js
await drive.longPress('cart.item')
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. [Control ID, path, native object, or coordinates](../../intro/element.md). Android uses physical pixels and iOS uses points. |

## drive.input {#input}

Tap the field, clear it, and type. Use an empty string to clear only. Android skips clearing known empty fields. If text is unreadable, it sends Ctrl+A and Backspace. Results depend on shortcut support.

### Example

```js
await drive.input('form.text', 'hello')
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. [Control ID, path, native object, or coordinates](../../intro/element.md). Android uses physical pixels and iOS uses points. |
| `text` | Required string. Android text must be representable by KeyCharacterMap. |

## drive.scroll {#scroll}

Swipe in the specified direction. Momentum scrolling may continue after return.

### Example

```js
await drive.scroll('form.results', 'up')
```

### Parameters

| Parameter | Description |
| --- | --- |
| `target` | Required. [Control ID, path, native object, or coordinates](../../intro/element.md). Android uses physical pixels and iOS uses points. |
| `direction` | Required. Choose up, down, left, or right. |
