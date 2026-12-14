# drive

在应用中执行手势、输入文字，或等待控件达到指定状态。下面以已连接的 Android ApiDemo 为例。

在应用内脚本中使用这些能力，参见 [SDK · drive](../sdk/drive/)。

## 常见调用

点击按钮或屏幕位置。

```json
{"action":"click","target":"R.id.api_menu_input"}
```

## 可用动作

[click](#click) · [long-press](#long-press) · [input](#input) · [scroll](#scroll) · [wait](#wait)

所有动作可传整数 `port` 选择后台。可用 `session` 指定会话；恰有一个就绪会话时可以省略。

下文返回值位于 `structuredContent.result`。失败时检查 `isError` 和 `structuredContent`。

## click

点击按钮或屏幕位置。

```json
{"action":"click","target":"R.id.api_menu_input"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `click`。 |
| `target` | 必填 | 控件标识、逐层查找路径或屏幕坐标。参见[元素定位](../intro/element.md)。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.result.ok` | boolean | 操作成功时为 true。 |
| `structuredContent.result.action` | string | 本次手势类型 `click`。 |

Android 标识示例为 `R.id.search_button`，iOS 使用 accessibility identifier。目标也可为逐层查找路径，如 `["id::R.id.search_panel","text::Search"]`，或非负坐标 `{"x":180,"y":320}`。Android 的坐标单位为物理像素，iOS 为 points。路径和坐标直接传 JSON 数组或对象。

## long-press

长按控件或位置。

```json
{"action":"long-press","target":{"x":180,"y":320}}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `long-press`。 |
| `target` | 必填 | 控件标识、逐层查找路径或屏幕坐标。参见[元素定位](../intro/element.md)。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.result.ok` | boolean | 操作成功时为 true。 |
| `structuredContent.result.action` | string | 本次手势类型 `longPress`。 |

## input

向目标输入文本。

```json
{"action":"input","target":"R.id.search_input","text":"Mobile Easy Use"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `input`。 |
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

## scroll

在目标区域滑动。

```json
{"action":"scroll","target":{"x":180,"y":320},"direction":"up"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `scroll`。 |
| `target` | 必填 | 控件标识、逐层查找路径或屏幕坐标。参见[元素定位](../intro/element.md)。 |
| `direction` | 必填 | 手指滑动方向：up、down、left 或 right。 |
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

## wait

等待控件达到指定状态。

```json
{"action":"wait","target":"R.id.api_input_root","state":"visible"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `wait`。 |
| `target` | 必填 | 控件标识或路径，供 SDK 在每次检查时重新定位。参见[元素定位](../intro/element.md)。 |
| `state` | 必填 | 等待条件：exists、visible、hidden、focused 或 enabled。 |
| `timeout-ms` | 可选 | MEU 等待响应和设备等待控件状态都使用此时长，单位为毫秒，正整数，默认 5000。 |
| `interval-ms` | 可选 | 检查间隔，正整数毫秒，默认 100。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.result.ok` | boolean | 操作成功时为 true。 |

如果工具先报告请求超时，设备上的等待可能仍在进行。
