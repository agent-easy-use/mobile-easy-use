# inspect.source · 源码位置观察

## 使用场景

要知道购物车刷新执行到某行时局部变量 count 的值，可以在该行建立观察点。

## 示例

Android 示例。将示例中的本机源码路径、行号、变量和控件替换为应用实际定义。

```js
export default async function() {
  // Android
  const watcher = await inspect.source.watch(
    { file: '/project/Cart.kt', line: 25 },
    { capture: { quantity: 'count' }, stack: 2 }
  )
  let snapshot
  try {
    const click = await drive.click('R.id.refresh')
    if (!click.ok) throw new Error(click.error.message)
    const ready = await drive.wait('R.id.cart_ready', 'visible')
    if (!ready.ok) throw new Error(ready.error.message)
  } finally {
    snapshot = await watcher.stop()
  }
  return snapshot
}
```

## 参数

| 参数 | Android | iOS |
| --- | --- | --- |
| `definition` | file、line | file、line，或 SDK 形式 `{kind: 'address', address}` |
| `condition`（definition 内） | 同步谓词，如 `({ get }) => get('count') > 0`；get 只在当前命中回调内有效 | 当前 LLDB 栈帧中的原生条件表达式 |
| `options.capture` | 输出字段映射到局部变量名或同步函数 | 输出字段映射到原生表达式字符串 |
| `options.stack` | 0–2147483647，默认 0 | 0–256，默认 0 |

## 返回值

### watch 返回观察对象

`const watcher = await inspect.source.watch(definition, options)` 成功后得到一个观察对象。安装失败时 Promise 会拒绝。上面的示例调用 `stop()`，将最终快照作为脚本结果返回。

| 成员 | 类型 | 如何使用 |
| --- | --- | --- |
| `watcher.status` | `'registered'` 或 `'removed'` | 查看观察任务是否已移除。清理失败且仍为 registered 时，可在同一对象上重试 stop。 |
| `watcher.current()` | Promise，解析为快照 | 读取累计记录，读取后继续采集。 |
| `watcher.stop()` | Promise，解析为快照 | 停止观察并读取最终记录。 |

### current 和 stop 返回快照

下面是 Android 上一次源码行命中的示意快照。它对应上例的采集配置 `{ quantity: 'count' }`，从 `data[0].capture.quantity` 可以读到命中时局部变量 count 的值。

```json
{
  "ok": true,
  "location": { "status": "bound", "method": "Lcom/example/Cart;.refresh()V" },
  "data": [{
    "hitId": "h1",
    "timestamp": "2026-01-15T09:30:00.000Z",
    "threadId": 1024,
    "threadName": "main",
    "capture": { "quantity": 3 },
    "stack": [{
      "className": "com.example.Cart",
      "methodName": "refresh",
      "sourceFile": "Cart.kt",
      "line": 25
    }]
  }],
  "error": null
}
```

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `ok` | boolean | 本次采集或清理是否成功。 |
| `data` | 记录数组 | 截至读取时已收集的记录，采集失败时也可能保留部分数据。 |
| `error` | string 或 null | 成功时为 null，失败时说明原因。 |
| `location.status` | `'waiting'` 或 `'bound'` | Android 可选。waiting 表示尚未绑定，例如目标类仍待加载；bound 表示断点已安装。 |
| `location.method` | string 或 null | Android 可选。绑定时可核对实际方法签名；尚无匹配方法时为 null。 |

在 Android 上，`bound` 且 `data: []` 表示断点已绑定，目前还没有记录到满足采集条件的命中。iOS 快照没有 location 字段；两端均可从 data 查看实际记录。

### data 中的一次源码行命中

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `hitId` | string | 本观察任务中的命中编号。 |
| `timestamp` | string | 命中时的采集时间。 |
| `threadId`、`threadName` | number、string 或 null | 命中线程的 ID 与名称。 |
| `capture` | object，可选 | 键来自 options.capture，值为命中时读取的变量或表达式结果。iOS 返回 JSON 值。 |
| `stack` | 栈帧数组，可选 | 请求栈并采集成功时提供。Android 帧含 className、methodName；iOS 帧含 function、module。两端的 sourceFile、line 均可能为 null。 |

## 补充说明

Android 的 bound 表示已按 APK 的行号表绑定，可核对实际方法签名。本地源码发生变化时，同一方法的行号也可能对应另一条语句。iOS 采集值为命中时的 JSON 快照，current() 读取已有记录。

### Android 能读取哪些变量

`get('count')` 先按名字查找当前命中帧中可见的参数和局部变量，再尝试同名实例字段。编译产物缺少局部变量调试信息、变量已离开作用域或已被优化时，读取可能失败。检查快照的 `ok`、`error` 和已有记录，避免把缺失值当作零。

`get` 接受单个名字；要计算表达式，在同步回调中写 JavaScript，例如 `({ get }) => get('count') > 0`。在回调内提取需要留存的字段。保存原生对象的引用只能供以后访问该对象，无法固定命中时的字段值。

### iOS 如何写采集表达式

表达式使用命中位置的源语言和当前栈帧。对于局部变量 `title` 和 `items`，下面分别是 Objective-C 和 Swift 的采集配置示例，实际名称和类型须与当前构建匹配。

| 源语言 | options.capture 示例 |
| --- | --- |
| Objective-C，title 为 NSString 指针 | `{ hasTitle: 'title != nil', length: '[title length]' }` |
| Swift，items 为数组 | `{ count: 'items.count', empty: 'items.isEmpty' }` |

LLDB 在命中时求值，SDK 在读取快照时返回已采集的数据。布尔值和字符串按相应 JSON 类型返回，超出 JavaScript 安全整数范围的整数用十进制字符串表示。复杂对象可能只提供调试器摘要；需要具体字段时直接在 capture 中选择该字段。Host 按需连接调试器，采集完成后调用 `watcher.stop()` 释放本次观察。
