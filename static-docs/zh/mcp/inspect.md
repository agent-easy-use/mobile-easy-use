# inspect

读取当前 UI，或先启动观察，再触发应用行为并读取记录。旧版调用中的 `action` 和 UI 的 `operation` 已移入工具名，查询状态时用 `state` 指定要检查的状态。

所有工具都可用 `session` 指定会话，只有一个就绪会话时可以省略。在应用内编写脚本见 [SDK · inspect](../sdk/inspect/)。

## UI 即时查询 {#ui}

| 工具 | 参数示例 | 成功时的 `structuredContent.result` |
| --- | --- | --- |
| `inspect.ui.state` | `{"state":"visible","target":"R.id.checkout"}` | 布尔值。支持 exists、visible、hidden、focused、enabled。hidden 要求元素存在且不可见。 |
| `inspect.ui.tree` | `{"target":"R.id.checkout","depth":2}` | 轻量的控件树，每个节点都有临时标识 `meuId`。`depth` 默认 3，范围 0–64。 |
| `inspect.ui.layout` | `{"target":"meuId::12"}` | 查看控件自身的尺寸、边距以及影响其尺寸的布局规则。 |
| [`inspect.ui.style`](../sdk/inspect/ui.md#style) | `{"target":"meuId::12"}` | 查看控件的可见状态、可见区域、不透明度、背景色、视觉变换和文本样式。`visible` 为 `partial` 或 `none` 时查看 `visibilityReason`，为 `partial` 时还可查看 `visibleBounds`。 |
| `inspect.ui.screenshot` | `{}` 或 `{"target":"R.id.checkout","in-window":true}` | 截图的 filePath、width、height。省略 target 截取窗口，传入 target 截取元素，添加 in-window 可在窗口中标出元素。 |

已知标识或路径时，直接传入 `target`。也可以从 `inspect.ui.tree` 的结果中获取目标节点的 `meuId`。例如，在同一会话中传入 `{"target":"meuId::12"}`，可以继续查看这个节点的子树、查询布局和样式，或通过 `drive.click` 点击它。详见[元素定位](../intro/element.md)。

如果 `inspect.ui.state` 的 `visible` 查询返回 `true`，用 `inspect.ui.style` 区分完整可见和部分可见。要确认其他控件的遮挡，用 `{"target":"meuId::12","in-window":true}` 调用 `inspect.ui.screenshot`。

要比较多个节点的位置，用 `{"target":"R.id.checkout","depth":2,"space":"target"}` 调用 `inspect.ui.tree`。每个节点都会附带相对于 `R.id.checkout` 的像素范围 `bounds`。`space` 也支持 `local`、`parent`、`window` 和 `screen`。

查看文字时，用 `text.content` 读取原文。在 Android 上，如果 `text.ellipsized` 为 `true`，可通过 `text.displayedText` 查看省略后的内容。在 iOS 上，用目标控件的截图确认文字是否完整。

## 持续观察

先用 `inspect.log`、`inspect.method` 或 `inspect.source` 创建观察并保存 `structuredContent.watchId`，再触发应用行为。在同一会话中调用 `inspect.stop` 获取最终的 `structuredContent.data`。采集中途可用 `inspect.current` 查看累计记录。采集失败时，快照中仍可能有部分数据。

## inspect.log {#log}

按标签收集后续日志。

```json
{"tag":"Checkout"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `tag` | 必填 | 日志标签；Android 精确匹配日志的 tag，iOS 匹配 NSLog 消息的标签前缀。可传一个字符串或非空数组。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.watchId` | string | 当前会话的观察 ID；用 inspect.current 读取累计快照，用 inspect.stop 结束观察。 |

| 平台与语言 | 应用源码 | 标签取自 |
| --- | --- | --- |
| Android · Java | `Log.d("Checkout", "started");` | `Log.d` 的第一个参数 |
| iOS · Objective-C | `NSLog(@"[Checkout] started");` | 消息开头的 `[Checkout]` |
| iOS · Swift | `NSLog("[Checkout] started")` | 消息开头的 `[Checkout]` |

以上三例都传 `{"tag":"Checkout"}`。

表中的[回调模块](../cli/exec.md#回调模块)可传同步函数的内联模块（如 `export default () => true`），也可传 `./hooks.js` 或 `./hooks.js#函数名`。

## inspect.method {#method}

记录指定方法的调用。

```json
{"class":"CartViewController","selector":"- refresh:"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `class` | 必填 | 目标类名。Android 使用完整 Java 类名，iOS 使用 Objective-C 类名。 |
| `method` | Android 必填 | Java 方法名，与 iOS selector 二选一。 |
| `argument-types` | 可选 | Android 参数类型数组，用于选定重载；空数组表示无参。 |
| `selector` | iOS 必填 | Objective-C selector，含实例或类方法前缀，例如 `- refresh:`。 |
| `stack` | 可选 | 采集调用栈的深度，非负整数，默认 0。 |
| `filter-js` | 可选 | 回调模块。函数接收原方法实参，返回 true 时处理该调用。 |
| `enter-js` | 可选 | 回调模块。函数接收 `{ receiver, args }`，返回要记录的 JSON 字段对象。 |
| `leave-js` | 可选 | 回调模块。函数接收 `{ receiver, args, result, exception }`，返回要记录的 JSON 字段对象。iOS 的 `exception` 为 `undefined`。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.watchId` | string | 当前会话的观察 ID；用 inspect.current 读取累计快照，用 inspect.stop 结束观察。 |

## inspect.source {#source}

观察源码行命中及局部值。

```json
{"file":"./Cart.java","line":42,"capture-js":"export default () => ({ quantity: 'count' })"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `file` | 必填 | 当前构建对应的本机源码文件路径。 |
| `line` | 必填 | 源码行号，从 1 开始。 |
| `condition` | 可选 | Android 传回调模块，例如 `export default ({ get }) => get("count") > 0`。iOS 传 LLDB 表达式，例如 `count > 0`。 |
| `stack` | 可选 | 采集调用栈的深度，非负整数，默认 0。 |
| `capture` | 二选一，可省略 | 对象，键为输出字段名，值为 Android 局部变量名或 iOS 表达式。 |
| `capture-js` | 二选一，可省略 | Android 回调模块。安装时调用无参函数取得采集映射，每项填局部变量名或命中时执行的同步函数。与 `capture` 互斥。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.watchId` | string | 当前会话的观察 ID；用 inspect.current 读取累计快照，用 inspect.stop 结束观察。 |

## inspect.current {#current}

读取累计记录，保留观察任务。

```json
{"watchId":"WATCH_ID"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `watchId` | 必填 | 启动观察时返回的 ID，必须属于当前会话。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.data` | array | 累计记录；采集失败时仍可能有部分数据。 |
| `structuredContent.error` | string | 仅在采集失败时出现，说明失败原因。 |

## inspect.stop {#stop}

结束观察并读取最终记录。

```json
{"watchId":"WATCH_ID"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `watchId` | 必填 | 启动观察时返回的 ID，必须属于当前会话。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.data` | array | 累计记录；采集失败时仍可能有部分数据。 |
| `structuredContent.error` | string | 仅在采集失败时出现，说明失败原因。 |
