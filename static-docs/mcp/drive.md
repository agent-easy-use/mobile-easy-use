# drive

在应用中执行手势、输入文字，或等待控件达到指定状态。首次使用请先调用 `session.connect` 连接应用。

在应用内脚本中使用这些能力，参见 [SDK · drive](../sdk/drive/)。

## 常见调用

打开搜索页时，先调用 `drive.click` 点击入口。下面的控件标识需要替换为你的应用中的实际标识。

```json
{"target":"R.id.open_search"}
```

点击完成后，调用 `drive.wait` 确认目标页的搜索框已可见。

```json
{"target":"R.id.search_field","state":"visible"}
```

## 可用工具

[drive.click](#click) · [drive.longPress](#long-press) · [drive.input](#input) · [drive.scroll](#scroll) · [drive.wait](#wait)

所有工具可传整数 `port` 选择后台。可用 `session` 指定会话；恰有一个就绪会话时可以省略。

下文返回值位于 `structuredContent.result`。失败时检查 `isError` 和 `structuredContent`。

## drive.click {#click}

点击按钮或屏幕位置。

```json
{"target":"R.id.open_search"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `target` | 必填 | 控件标识、逐层查找路径或屏幕坐标。参见[元素定位](../intro/element.md)。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.result.ok` | boolean | 操作成功时为 true。 |
| `structuredContent.result.action` | string | 本次手势类型 `click`。 |

Android 标识示例为 `R.id.search_button`，iOS 使用 accessibility identifier。目标也可为逐层查找路径，如 `["id::R.id.search_panel","text::Search"]`，或非负坐标 `{"x":180,"y":320}`。Android 的坐标单位为物理像素，iOS 为 points。路径和坐标直接传 JSON 数组或对象。

## drive.longPress {#long-press}

长按控件或位置。

```json
{"target":{"x":180,"y":320}}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `target` | 必填 | 控件标识、逐层查找路径或屏幕坐标。参见[元素定位](../intro/element.md)。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.result.ok` | boolean | 操作成功时为 true。 |
| `structuredContent.result.action` | string | 本次手势类型 `longPress`。 |

## drive.input {#input}

先清空输入框中的旧内容，再输入指定文本。只清空时传 `"text":""`。

```json
{"target":"R.id.search_input","text":"Mobile Easy Use"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `target` | 必填 | 控件标识、逐层查找路径或屏幕坐标。参见[元素定位](../intro/element.md)。 |
| `text` | 必填 | 要输入的文本。输入前会清空旧内容，传空字符串可清空输入框。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.result.ok` | boolean | 操作成功时为 true。 |
| `structuredContent.result.action` | string | 本次手势类型 `input`。 |
| `structuredContent.result.textLength` | number | 输入文本的长度。 |

## drive.scroll {#scroll}

在目标区域滑动。

```json
{"target":{"x":180,"y":320},"direction":"up"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `target` | 必填 | 控件标识、逐层查找路径或屏幕坐标。参见[元素定位](../intro/element.md)。 |
| `direction` | 必填 | 手指滑动方向。要查看普通列表下方的内容，使用 `up`。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.result.ok` | boolean | 操作成功时为 true。 |
| `structuredContent.result.action` | string | 本次手势类型 `scroll`。 |
| `structuredContent.result.direction` | string | 手指移动方向。 |
| `structuredContent.result.startX` | number | 起点横坐标。 |
| `structuredContent.result.startY` | number | 起点纵坐标。 |
| `structuredContent.result.endX` | number | 终点横坐标。 |
| `structuredContent.result.endY` | number | 终点纵坐标。 |

## drive.wait {#wait}

等待控件达到指定状态。

```json
{"target":"R.id.api_input_root","state":"visible"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `target` | 必填 | 控件标识或路径，供 SDK 在每次检查时重新定位。参见[元素定位](../intro/element.md)。 |
| `state` | 必填 | `exists` 表示控件存在，`visible` 表示可见，`hidden` 要求控件仍存在且不可见。用 `focused` 检查焦点，用 `enabled` 检查是否启用。 |
| `timeout-ms` | 可选 | MEU 等待响应和设备等待控件状态都使用此时长，单位为毫秒，正整数，默认 5000。 |
| `interval-ms` | 可选 | 检查间隔，正整数毫秒，默认 100。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.result.ok` | boolean | 操作成功时为 true。 |

如果工具先报告请求超时，设备上的等待可能仍在进行。
