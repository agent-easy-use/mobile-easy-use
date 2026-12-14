# drive · 输入手势

选择手势并等待它执行结束。要验证点击或输入之后的业务结果，可再[等待指定条件](./wait.md)。下面的控件名需要与当前页面对应。

## drive.click {#click}

点击目标，在 Android ApiDemo 首页可用它打开输入示例。

### 示例

```js
const result = await drive.click('R.id.api_menu_input')
if (!result.ok) throw new Error(result.error.message)
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。[控件标识、路径、原生对象或屏幕坐标](../../intro/element.md)。Android 坐标用物理像素，iOS 用 points。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `ok` | boolean | 动作成功为 true。 |
| `action` | string | 本次动作为 click。 |
| `error` | object | 失败时含 code 和 message。重试前可先检查页面状态。 |

## drive.longPress {#longPress}

长按目标 600 毫秒，例如触发控件的长按菜单。

### 示例

```js
const result = await drive.longPress('cart.item')
if (!result.ok) throw new Error(result.error.message)
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。[控件标识、路径、原生对象或屏幕坐标](../../intro/element.md)。Android 坐标用物理像素，iOS 用 points。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `ok` | boolean | 动作成功为 true。 |
| `action` | string | 本次动作为 longPress。 |
| `error` | object | 失败时含 code 和 message。重试前可先检查页面状态。 |

## drive.input {#input}

点击目标输入框，清空已有内容，再输入指定文本。传空字符串可清空输入框。Android 在能确认输入框为空时跳过清空；如果无法读取当前内容，会发送 Ctrl+A 和退格键，具体效果取决于控件对快捷键的处理。

### 示例

```js
const result = await drive.input('form.text', 'hello')
if (!result.ok) throw new Error(result.error.message)
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。[控件标识、路径、原生对象或屏幕坐标](../../intro/element.md)。Android 坐标用物理像素，iOS 用 points。 |
| `text` | 必填字符串。Android 文本需能通过 KeyCharacterMap 表达。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `ok` | boolean | 动作成功为 true。 |
| `action` | string | 本次动作为 input。 |
| `textLength` | number | 输入文本的长度。 |
| `error` | object | 失败时含 code 和 message。重试前可先检查页面状态。 |

## drive.scroll {#scroll}

在指定区域按手指移动方向滑动。返回后惯性滚动可能仍在继续。

### 示例

```js
const result = await drive.scroll('form.results', 'up')
if (!result.ok) throw new Error(result.error.message)
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。[控件标识、路径、原生对象或屏幕坐标](../../intro/element.md)。Android 坐标用物理像素，iOS 用 points。 |
| `direction` | 必填，up、down、left 或 right。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `ok` | boolean | 动作成功为 true。 |
| `action` | string | 本次动作为 scroll。 |
| `direction` | string | 本次手指移动方向。 |
| `startX`、`startY`、`endX`、`endY` | number | 实际滑动的起点与终点坐标。 |
| `error` | object | 失败时含 code 和 message。重试前可先检查页面状态。 |
