# inspect.source · 源码位置观察

## 使用场景

要知道购物车刷新执行到某行时局部变量 count 的值，可以在该行建立观察点。

## 示例

### 启动观察

```js
const watchId = await inspect.source.watch({ file: '/project/Cart.kt', line: 25 }, { capture: { quantity: 'count' } })
```

### 包含清理步骤的完整脚本

Android 示例。将示例中的本机源码路径、行号、变量和控件替换为应用实际定义。

```js
export default async function() {
  // Android
  const watchId = await inspect.source.watch(
    { file: '/project/Cart.kt', line: 25 },
    { capture: { quantity: 'count' }, stack: 2 }
  )
  let snapshot
  try {
    await drive.click('R.id.refresh')
    await drive.wait('R.id.cart_ready', 'visible')
  } finally {
    snapshot = await inspect.stop(watchId)
  }
  return snapshot
}
```

## 参数

| 参数 | Android | iOS |
| --- | --- | --- |
| `definition` | file、line | file、line，或 SDK 形式 `{kind: 'address', address}` |
| `condition`（definition 内） | 同步谓词，如 `({ get }) => get('count') > 0`；get 只在当前命中回调内有效 | 同样使用同步 JS 谓词 |
| `options.capture` | 输出字段映射到局部变量名或同步函数 | 输出字段映射到局部变量名或同步函数 |
| `options.stack` | 0–2147483647，默认 0 | 0–256，默认 0 |

## 返回值

### watch 返回 watchId

`const watchId = await inspect.source.watch(definition, options)` 成功后得到会话内的字符串 ID。安装失败时 Promise 会拒绝。上面的示例调用 `inspect.stop(watchId)`，将最终快照作为脚本结果返回。

| 成员 | 类型 | 如何使用 |
| --- | --- | --- |
| `inspect.current(watchId)` | Promise，解析为快照 | 读取累计记录，读取后继续采集。 |
| `inspect.stop(watchId)` | Promise，解析为快照 | 停止观察并读取最终记录。 |

### current 和 stop 返回快照

下面是 Android 上一次源码行命中的示意快照。它对应上例的采集配置 `{ quantity: 'count' }`，从 `data[0].capture.quantity` 可以读到命中时局部变量 count 的值。

```json
{
  "location": {
    "status": "bound",
    "method": "Lcom/example/Cart;.refresh()V"
  },
  "data": [
    {
      "timestamp": "2026-12-17T10:00:00.123Z",
      "threadId": 12345,
      "threadName": "main",
      "capture": {
        "quantity": 3
      },
      "stack": [
        {
          "className": "com.example.Cart",
          "methodName": "refresh",
          "fileName": "Cart.kt",
          "lineNumber": 25
        }
      ]
    }
  ]
}
```

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `data` | 记录数组 | 截至读取时已收集的记录，采集失败时也可能保留部分数据。 |
| `error` | string | 仅失败时出现，`data` 中可能仍有部分记录。 |
| `location.status` | `'waiting'` 或 `'bound'` | iOS 注册成功即为 bound。waiting 表示尚未绑定，例如目标类仍待加载；bound 表示断点已安装。 |
| `location.method` | string 或 null | 实际绑定的方法，无法获取时为 null。 |

在 Android 上，`bound` 且 `data: []` 表示断点已绑定，目前还没有记录到满足采集条件的命中。两端均可从 data 查看实际记录。

### data 中的一次源码行命中

未请求变量和调用栈时，每次命中仍会记录时间和线程信息。可通过 `data.length` 统计命中次数。

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `timestamp` | string | 断点命中时间，采用 ISO 8601 格式。 |
| `threadId` | number | 线程 ID。 |
| `threadName` | string 或 null | 线程名称，无法获取时为 null。 |
| `capture` | object，可选 | 键来自 options.capture，值为命中时读取的变量或表达式结果。iOS 返回 JSON 值。 |
| `stack` | 栈帧数组，可选 | 请求栈并采集成功时提供。Android 帧含 className、methodName；iOS 帧含 function、module。两端均使用 `fileName` 和 `lineNumber`，缺失时为 null。 |

## 补充说明

Android 的 bound 表示已按 APK 的行号表绑定，可核对实际方法签名。本地源码发生变化时，同一方法的行号也可能对应另一条语句。

### Android 能读取哪些变量

`get('count')` 先按名字查找当前命中帧中可见的参数和局部变量，再尝试同名实例字段。编译产物缺少局部变量调试信息、变量已离开作用域或已被优化时，读取可能失败。检查快照的 `error` 和已有记录，避免把缺失值当作零。

`get` 接受单个名字；要计算表达式，在同步回调中写 JavaScript，例如 `({ get }) => get('count') > 0`。在回调内提取需要留存的字段。保存原生对象的引用只能供以后访问该对象，无法固定命中时的字段值。

### iOS 源码观察

在 arm64 真机或模拟器上，选择变量初始化之后的可执行行。地址观察只提供命中和调用栈。

`get` 读取命中位置可见且可以恢复的参数、局部变量和闭包捕获值。支持常用数值、布尔值、字符串、这些类型的单层 Swift Optional（`nil` 返回 `null`）及可识别的 Objective-C 对象。能读取的变量不一定可写。优化掉的变量和不支持的 Swift 类型会在快照中报告错误。计算字段使用同步 JS 回调，例如 `{ total: ({ get }) => get('price') * 2 }`。
