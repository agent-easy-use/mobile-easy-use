# inspect

读取当前界面，或启动观察以记录接下来发生的事件。

所有工具都可用 `session` 指定会话，只有一个就绪会话时可以省略。在应用内编写脚本见 [SDK · inspect](../sdk/inspect/)。

## UI 即时查询 {#ui}

| 工具 | 参数示例 | 成功时的 `structuredContent.result` |
| --- | --- | --- |
| `inspect.ui.state` | `{"state":"visible","target":"R.id.checkout"}` | 布尔值。支持 exists、visible、hidden、focused、enabled。hidden 要求元素存在且不可见。 |
| `inspect.ui.tree` | `{"target":"R.id.checkout","depth":2}` | 轻量的控件树。同一会话中，同一控件实例的 `meuId` 保持不变。`depth` 默认 3，范围 0–64。 |
| `inspect.ui.layout` | `{"target":"meuId::12"}` | 查看控件自身的尺寸、边距以及影响其尺寸的布局规则。 |
| [`inspect.ui.style`](../sdk/inspect/ui.md#style) | `{"target":"meuId::12"}` | 查看控件的可见状态、可见区域、不透明度、背景色、视觉变换、文本样式和图片缩放信息。`visible` 为 `partial` 或 `none` 时查看 `visibilityReason`，为 `partial` 时还可查看 `visibleBounds`。 |
| `inspect.ui.screenshot` | `{}` 或 `{"target":"R.id.checkout","in-window":true}` | 截图路径 `filePath`、左上角屏幕坐标 `screenX`、`screenY` 和宽高 `width`、`height`。省略 `target` 截取窗口。传入 `target` 截取控件，加 `in-window` 在窗口中标出目标。仅高亮时返回 `highlight: true`。坐标和尺寸单位为 px。 |

已知标识或路径时，直接传入 `target`。也可以从 `inspect.ui.tree` 的结果中获取目标节点的 `meuId`。例如，在同一会话中传入 `{"target":"meuId::12"}`，可以继续查看这个节点的子树、查询布局和样式，或通过 `drive.click` 点击它。详见[元素定位](../intro/element.md)。

如果 `inspect.ui.state` 的 `visible` 查询返回 `true`，用 `inspect.ui.style` 区分完整可见和部分可见。要确认其他控件的遮挡，用 `{"target":"meuId::12","in-window":true}` 调用 `inspect.ui.screenshot`。

要比较多个节点的位置，用 `{"target":"R.id.checkout","depth":2,"space":"target"}` 调用 `inspect.ui.tree`。每个节点都会附带相对于 `R.id.checkout` 的像素范围 `bounds`。`space` 也支持 `local`、`parent`、`window` 和 `screen`。

## 持续观察

先调用 `inspect.log`、`inspect.method` 或 `inspect.source`。返回的 `structuredContent` 示例

```json
{"watchId":"watch-m5h2td00-a6k9rs-1"}
```

触发操作后，将实际返回的 ID 传给同一会话的 `inspect.current` 查看累计记录，或传给 `inspect.stop` 停止观察并读取最终结果。下面是观察结算日志时 `inspect.stop` 返回的 `structuredContent` 节选。

```json
{"data":[{"tag":"Checkout","message":"started"}]}
```

请检查 `isError`。采集失败时也可能返回部分记录。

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

选择变量初始化之后的可执行行。每次命中都会记录时间和线程，按需采集局部变量和调用栈。

```json
{"file":"./Cart.java","line":42,"capture":{"quantity":"count"}}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `file` | 必填 | 当前构建对应的本机源码文件路径。 |
| `line` | 必填 | 源码行号，从 1 开始。 |
| `condition-js` | 可选 | 同步返回布尔值，例如 `export default ({ get }) => get("count") > 0`。 |
| `stack` | 可选 | 采集调用栈的深度，非负整数，默认 0，iOS 最多 256 层。 |
| `capture` | 二选一，可省略 | 对象，键为输出字段名，值为局部变量名。 |
| `capture-js` | 二选一，可省略 | 回调模块。安装时调用无参函数取得采集映射，每项填局部变量名或命中时执行的同步函数。与 `capture` 互斥。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.watchId` | string | 当前会话的观察 ID；用 inspect.current 读取累计快照，用 inspect.stop 结束观察。 |

## inspect.current {#current}

读取累计记录，保留观察任务。

```json
{"watchId":"watch-m5h2td00-a6k9rs-1"}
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
{"watchId":"watch-m5h2td00-a6k9rs-1"}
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
