# inspect

读取当前 UI，或创建持续观察任务，记录之后发生的日志、方法调用和源码行命中。

在应用内脚本中使用这些能力，参见 [SDK · inspect](../sdk/inspect/)。

## 常见调用

读取页面状态、结构、布局或图片。

```json
{"action":"ui","operation":"visible","target":"R.id.api_input_root"}
```

## 可用动作

[ui](#ui) · [log](#log) · [method](#method) · [source](#source) · [current](#current) · [stop](#stop)

所有动作可传整数 `port` 选择后台。可用 `session` 指定会话；恰有一个就绪会话时可以省略。

UI 结果位于 `structuredContent.result`；观察 ID 和快照直接位于 `structuredContent`。快照采集失败时仍可读取其中的记录。

## ui

读取页面状态、结构、布局或图片。

```json
{"action":"ui","operation":"visible","target":"R.id.api_input_root"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `ui`。 |
| `operation` | 必填 | UI 检查操作，支持值及返回类型见返回表。 |
| `target` | 依操作而定 | 控件标识或路径。screenshot 可省略以截取窗口，其余操作必填。参见[元素定位](../intro/element.md)。 |
| `depth` | 可选 | tree 的最大深度，0–64，默认 3。 |
| `space` | 可选 | layout 的坐标系：local（默认）、parent、window 或 screen。 |
| `in-window` | 可选 | 仅用于带 target 的 screenshot；在所属窗口画面中标出元素。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 操作 | 返回字段 | 类型 | 说明 |
| --- | --- | --- | --- |
| exists / visible / hidden / focused / enabled | `structuredContent.result` | boolean | 目标当前是否满足相应状态。 |
| tree | `structuredContent.result` | object | 以目标元素为根的节点树。 |
| layout | `structuredContent.result` | object | 所选坐标系下的尺寸和位置。 |
| screenshot | `structuredContent.result` | object | 截图文件信息，含 filePath、width 和 height。 |

## log

按标签收集后续日志。

```json
{"action":"log","tag":"MEU.ApiDemo"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `log`。 |
| `tag` | 必填 | 日志标签；Android 匹配 liblog tag，iOS 匹配 NSLog 的标签前缀。 可传一个字符串或非空数组。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.watchId` | string | 当前会话的观察 ID；用 current 读取累计快照，用 stop 结束观察。 |

Android 匹配 liblog tag，iOS 匹配 NSLog 消息开头的 `[tag]`；两端都传不带方括号的标签名。

表中的[回调模块](../cli/exec.md#回调模块)可传同步函数的内联模块（如 `export default () => true`），也可传 `./hooks.js` 或 `./hooks.js#函数名`。

## method

记录指定方法的调用。

```json
{"action":"method","class":"CartViewController","selector":"- refresh:"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `method`。 |
| `class` | 必填 | 目标类名。Android 使用完整 Java 类名，iOS 使用 Objective-C 类名。 |
| `method` | Android 必填 | Java 方法名，与 iOS selector 二选一。 |
| `argument-types` | 可选 | Android 参数类型数组，用于选定重载；空数组表示无参。 |
| `selector` | iOS 必填 | Objective-C selector，含实例或类方法前缀，例如 `- refresh:`。 |
| `stack` | 可选 | 采集调用栈的深度，非负整数，默认 0。 |
| `filter-js` | 可选 | 回调模块。函数接收原方法实参，返回 true 时处理该调用。 |
| `enter-js` | 可选 | 回调模块。函数接收 `{ receiver, args }`，返回要记录的 JSON 字段对象。 |
| `leave-js` | 可选 | 回调模块。函数接收 `{ receiver, args, result, exception }`，返回要记录的 JSON 字段对象。iOS 的 `exception` 为 `undefined`。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.watchId` | string | 当前会话的观察 ID；用 current 读取累计快照，用 stop 结束观察。 |

## source

观察源码行命中及局部值。

```json
{"action":"source","file":"./Cart.java","line":42,"capture-js":"export default () => ({ quantity: 'count' })"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `source`。 |
| `file` | 必填 | 当前构建对应的本机源码文件路径。 |
| `line` | 必填 | 源码行号，从 1 开始。 |
| `condition` | 可选 | Android 传回调模块，例如 `export default ({ get }) => get("count") > 0`。iOS 传 LLDB 表达式，例如 `count > 0`。 |
| `stack` | 可选 | 采集调用栈的深度，非负整数，默认 0。 |
| `capture` | 二选一，可省略 | 对象，键为输出字段名，值为 Android 局部变量名或 iOS 表达式。 |
| `capture-js` | 二选一，可省略 | Android 回调模块。安装时调用无参函数取得采集映射，每项填局部变量名或命中时执行的同步函数。与 `capture` 互斥。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.watchId` | string | 当前会话的观察 ID；用 current 读取累计快照，用 stop 结束观察。 |

## current

读取累计记录，保留观察任务。

```json
{"action":"current","watchId":"WATCH_ID"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `current`。 |
| `watchId` | 必填 | 启动观察时返回的 ID，必须属于当前会话。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.ok` | boolean | 本次采集是否成功。 |
| `structuredContent.data` | array | 累计记录；采集失败时仍可能有部分数据。 |
| `structuredContent.error` | string / null | 失败原因，成功时为 null。 |

## stop

结束观察并读取最终记录。

```json
{"action":"stop","watchId":"WATCH_ID"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `stop`。 |
| `watchId` | 必填 | 启动观察时返回的 ID，必须属于当前会话。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.ok` | boolean | 本次采集是否成功。 |
| `structuredContent.data` | array | 累计记录；采集失败时仍可能有部分数据。 |
| `structuredContent.error` | string / null | 失败原因，成功时为 null。 |
